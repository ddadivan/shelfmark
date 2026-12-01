import { DOCUMENT } from '@angular/common';
import { inject, Service } from '@angular/core';
import type { Highlight } from '@shelfmark/contracts';
import { TOAST_KIND, ToastService } from '@shelfmark/ui';
import { copyText } from '../../../../core/browser/copy-text';
import { Translate } from '../../../../core/i18n/translate.service';
import { HighlightsStore } from '../../highlights/services/highlights.store';
import type { NotebookSource } from '../models/notebook-source.interface';
import { highlightAsQuote, highlightsAsText } from '../utils/copy-highlights';

/** What the Notebook's buttons and item menus do besides the store's own changes: the copies. */
@Service({ autoProvided: false })
export class NotebookActionsService {
  private readonly doc = inject(DOCUMENT);
  private readonly store = inject(HighlightsStore);
  private readonly toasts = inject(ToastService);
  private readonly translate = inject(Translate);

  /** All highlights as plain text, the passages in the order of the Notebook (text, then orphaned). */
  async copyAll(source: NotebookSource): Promise<void> {
    const ordered = [...this.store.inText(), ...this.store.orphaned()].map(
      (item) => item.highlight,
    );
    await this.copy(highlightsAsText(ordered, source, this.translate.t('notebook.copy.noteLabel')));
  }

  async copyQuote(highlight: Highlight, source: NotebookSource): Promise<void> {
    await this.copy(highlightAsQuote(highlight, source));
  }

  /** The selected passage as it is (the toolbar's Copy). */
  async copyPassage(text: string): Promise<void> {
    await this.copy(text);
  }

  private async copy(text: string): Promise<void> {
    const done = await copyText(this.doc, text);
    this.toasts.show({
      kind: done ? TOAST_KIND.Success : TOAST_KIND.Danger,
      title: this.translate.t(done ? 'notebook.copy.done' : 'notebook.copy.failed'),
    });
  }
}
