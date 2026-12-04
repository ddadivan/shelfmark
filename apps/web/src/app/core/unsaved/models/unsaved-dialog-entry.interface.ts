import type { UiDialogRef } from '@shelfmark/ui';

/** An open form dialog that opted out of closing on Back (`closeOnNavigation: false`). */
export interface UnsavedDialogEntry {
  ref: Pick<UiDialogRef<unknown>, 'close' | 'isClosing'>;
  unsaved: () => boolean;
}
