import { DOCUMENT } from '@angular/common';
import { inject, Injector, Service } from '@angular/core';
import { DIGEST_LIMIT, LINK_LIMIT } from '@shelfmark/contracts';
import { DialogService, TOAST_KIND, ToastService } from '@shelfmark/ui';
import { copyText } from '../../../../core/browser/copy-text';
import { Translate } from '../../../../core/i18n/translate.service';
import { LinkInlineEditService } from '../../../link-preview/services/link-inline-edit.service';
import { LinkPreviewService } from '../../../link-preview/services/link-preview.service';
import { DIGEST_LOAD_STATE } from '../../digest/models/digest-load-state.const';
import { DigestStore } from '../../digest/services/digest.store';
import { NOTEBOOK_TAB } from '../../notebook/models/notebook-tab.const';
import { NotebookService } from '../../notebook/services/notebook.service';
import type { ArticleAskEntry } from '../models/article-ask-entry.interface';
import { fitText } from '../../utils/fit-text';
import { answerAsText } from '../utils/answer-text';
import { appendToNote } from '../utils/append-to-note';

/**
 * What the buttons under an article answer do (Notebook › Ask): Copy (the text with its `[¶N]`
 * markers), Add to digest (a point without the markers, cut to fit; a toast offers to open the
 * Digest) and Save as note (after a confirm, appended to the end of the link note, never
 * replacing it; a note that would pass `LINK_LIMIT.NoteMax` is left alone and the confirm says
 * so). Page-scoped next to the stores it uses.
 */
@Service({ autoProvided: false })
export class ArticleAskActionsService {
  private readonly doc = inject(DOCUMENT);
  private readonly digest = inject(DigestStore);
  private readonly notebook = inject(NotebookService);
  // Read when a note is saved, not before: the page's link service is not needed to show the chat.
  private readonly injector = inject(Injector);
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);
  private readonly translate = inject(Translate);

  async copy(entry: ArticleAskEntry): Promise<void> {
    const done = await copyText(this.doc, answerAsText(entry.segments, { citations: true }));
    this.toasts.show({
      kind: done ? TOAST_KIND.Success : TOAST_KIND.Danger,
      title: this.translate.t(done ? 'notebook.copy.done' : 'notebook.copy.failed'),
    });
  }

  async addToDigest(entry: ArticleAskEntry): Promise<void> {
    // The stored Digest is read first, or it would replace the new point when it arrives.
    await this.digest.ensureLoaded();
    if (this.digest.load() !== DIGEST_LOAD_STATE.Ready) {
      this.toasts.show({ kind: TOAST_KIND.Danger, title: this.translate.t('digest.loadFailed') });
      return;
    }
    const text = fitText(answerAsText(entry.segments, { citations: false }), DIGEST_LIMIT.PointMax);
    if (text === '' || !this.digest.addPoint(text)) {
      this.toasts.show({
        kind: TOAST_KIND.Warn,
        title: this.translate.t('articleAsk.digest.full', { count: DIGEST_LIMIT.PointsMax }),
      });
      return;
    }
    this.toasts.show({
      kind: TOAST_KIND.Success,
      title: this.translate.t('articleAsk.digest.added'),
      action: {
        label: this.translate.t('articleAsk.digest.view'),
        run: () => this.notebook.setTab(NOTEBOOK_TAB.Digest),
      },
    });
  }

  /** Appends the answer to the link note once the person agreed; answers whether it was written. */
  async saveAsNote(entry: ArticleAskEntry): Promise<boolean> {
    const preview = this.injector.get(LinkPreviewService);
    const link = preview.link();
    const answer = answerAsText(entry.segments, { citations: true });
    if (!link || answer === '') {
      return false;
    }
    const note = appendToNote(link.note, answer);
    if (note.length > LINK_LIMIT.NoteMax) {
      const left = Math.max(0, LINK_LIMIT.NoteMax - (link.note ?? '').trimEnd().length - 2);
      const copy = await this.dialogs.confirm({
        title: this.translate.t('articleAsk.note.tooLongTitle'),
        message: this.translate.t('articleAsk.note.tooLongMessage', {
          left,
          needed: answer.length,
        }),
        confirmLabel: this.translate.t('articleAsk.note.copyAnswer'),
        cancelLabel: this.translate.t('articleAsk.note.close'),
      });
      if (copy) {
        await this.copy(entry);
      }
      return false;
    }
    const sure = await this.dialogs.confirm({
      title: this.translate.t('articleAsk.note.confirmTitle'),
      message: this.translate.t('articleAsk.note.confirmMessage'),
      confirmLabel: this.translate.t('articleAsk.note.confirm'),
      cancelLabel: this.translate.t('articleAsk.note.cancel'),
    });
    if (!sure) {
      return false;
    }
    // Read again after the dialog: the note may have changed while it was open.
    const fresh = preview.link();
    if (fresh?.id !== link.id) {
      // The person moved to another link while the dialog was open: the note stays alone.
      return false;
    }
    const appended = appendToNote(fresh?.note ?? null, answer);
    const edits = this.injector.get(LinkInlineEditService);
    if (
      !fresh ||
      appended.length > LINK_LIMIT.NoteMax ||
      !(await edits.saveNote(fresh, appended))
    ) {
      return false;
    }
    this.toasts.show({
      kind: TOAST_KIND.Success,
      title: this.translate.t('articleAsk.note.saved'),
    });
    return true;
  }
}
