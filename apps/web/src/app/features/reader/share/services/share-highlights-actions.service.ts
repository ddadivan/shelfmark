import { inject, Service } from '@angular/core';
import { DIALOG_SIZE, DialogService, TOAST_KIND, ToastService } from '@shelfmark/ui';
import { Translate } from '../../../../core/i18n/translate.service';
import { ShareHighlightsDialogComponent } from '../components/share-highlights-dialog/share-highlights-dialog.component';
import type { ShareHighlightsDialogData } from '../models/share-highlights-dialog-data.interface';
import { LinkShareStore } from './link-share.store';

/**
 * Where "Share with highlights" starts (Notebook footer, the card menu, the Digest tab): opens the
 * dialog for an article, and answers the Digest tab's "Show on the shared page" switch against the
 * article's one share. Switching it on when nothing is shared yet opens the dialog instead of
 * publishing silently (ADR 0063 section 7).
 */
@Service()
export class ShareHighlightsActions {
  private readonly dialogs = inject(DialogService);
  private readonly share = inject(LinkShareStore);
  private readonly toasts = inject(ToastService);
  private readonly translate = inject(Translate);

  /** Opens the dialog; resolves when it is closed. */
  async open(linkId: string, title: string): Promise<void> {
    await this.dialogs.open<ShareHighlightsDialogComponent, void, ShareHighlightsDialogData>(
      ShareHighlightsDialogComponent,
      { size: DIALOG_SIZE.Md, data: { linkId, title } },
    ).result;
  }

  /**
   * The Digest switch. With a share the same picks and settings are saved with `showDigest`
   * changed; without one, "on" opens the dialog and "off" has nothing to do. Resolves with whether
   * the share now shows the Digest.
   */
  async setShowDigest(linkId: string, title: string, on: boolean): Promise<boolean> {
    if (this.share.linkId() !== linkId) {
      await this.share.load(linkId);
    }
    if (!this.share.enabled()) {
      if (on) {
        await this.open(linkId, title);
      }
      return this.share.showDigest();
    }
    if (!(await this.share.setShowDigest(on))) {
      this.toasts.show({
        kind: TOAST_KIND.Danger,
        title: this.translate.t('sharedHighlights.digestSwitchFailed'),
      });
    }
    return this.share.showDigest();
  }
}
