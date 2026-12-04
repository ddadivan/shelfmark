import { inject, Service } from '@angular/core';
import type { UnsavedDialogEntry } from './models/unsaved-dialog-entry.interface';
import { UnsavedChanges } from './unsaved-changes.service';

/**
 * The open form dialogs (`guardUnsavedDialog`) for the route guard `unsavedDialogsGuard`: before a
 * navigation (the browser's Back or Forward, a link, a shortcut) goes on under an open form, it
 * asks "Discard changes?" while one of them holds input; Keep editing cancels the navigation, and
 * otherwise the dialogs close before the page changes. The dialogs are opened with
 * `closeOnNavigation: false`, so this is the only way Back closes them.
 */
@Service()
export class UnsavedDialogs {
  private readonly changes = inject(UnsavedChanges);
  private readonly open = new Set<UnsavedDialogEntry>();

  /** Called by `guardUnsavedDialog`; the returned function forgets the dialog. */
  register(entry: UnsavedDialogEntry): () => void {
    this.open.add(entry);
    return () => this.open.delete(entry);
  }

  /** Answers whether the navigation may go on; closes the dialogs when it does. */
  async canNavigate(): Promise<boolean> {
    // A dialog on its way out (saved, or closed before the app navigates) is not asked about.
    const open = [...this.open].filter((entry) => !entry.ref.isClosing);
    if (open.length === 0) {
      return true;
    }
    if (!(await this.changes.canDiscard(open.some((entry) => entry.unsaved())))) {
      return false;
    }
    for (const entry of open) {
      entry.ref.close();
      this.open.delete(entry);
    }
    return true;
  }
}
