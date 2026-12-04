import { DestroyRef, inject } from '@angular/core';
import { UiDialogRef } from '@shelfmark/ui';
import { listenBeforeUnload } from '../browser/listen-before-unload';
import { UnsavedChanges } from './unsaved-changes.service';
import { UnsavedDialogs } from './unsaved-dialogs.service';

/**
 * For a form dialog, called in its injection context: while `unsaved()` holds, a dismissal by the
 * person (Esc, the scrim, the close button, the sheet drag, `UiDialogRef.requestClose()` from
 * Cancel) asks "Discard changes?" first, and closing or reloading the tab asks the browser's own
 * prompt. Opened with `closeOnNavigation: false`, a navigation (Back included) asks too, through
 * the shell's `unsavedDialogsGuard`. A save closes through `close()` and is never asked; a Cancel button that should ask
 * too calls `ref.requestClose()` instead of `ref.close()`.
 */
export function guardUnsavedDialog(unsaved: () => boolean): void {
  const ref = inject(UiDialogRef, { optional: true });
  const changes = inject(UnsavedChanges);
  ref?.setCloseGuard(() => changes.canDiscard(unsaved()));
  listenBeforeUnload(unsaved);
  if (ref) {
    const forget = inject(UnsavedDialogs).register({ ref, unsaved });
    inject(DestroyRef).onDestroy(forget);
  }
}
