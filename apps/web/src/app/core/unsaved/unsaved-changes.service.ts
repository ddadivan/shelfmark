import { inject, Service } from '@angular/core';
import { DialogService } from '@shelfmark/ui';
import { Translate } from '../i18n/translate.service';

/**
 * "Discard changes?" before an exit would drop what the person typed and has not saved (a form
 * dialog, the Digest editor, a highlight note, the import setup). Keep editing has focus; Esc and
 * the scrim answer Keep editing too. One question at a time: a second exit while it is open waits
 * for the same answer.
 */
@Service()
export class UnsavedChanges {
  private readonly dialogs = inject(DialogService);
  private readonly translate = inject(Translate);
  private asking: Promise<boolean> | null = null;

  /** Answers whether the exit may go on: `true` at once when nothing is unsaved. */
  canDiscard(unsaved: boolean): Promise<boolean> {
    if (!unsaved) {
      return Promise.resolve(true);
    }
    this.asking ??= this.dialogs
      .confirm({
        title: this.translate.t('unsaved.title'),
        message: this.translate.t('unsaved.message'),
        confirmLabel: this.translate.t('unsaved.discard'),
        cancelLabel: this.translate.t('unsaved.keep'),
        destructive: true,
      })
      .finally(() => {
        this.asking = null;
      });
    return this.asking;
  }
}
