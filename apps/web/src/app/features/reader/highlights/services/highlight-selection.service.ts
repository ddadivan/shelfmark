import { DOCUMENT } from '@angular/common';
import { inject, Service, signal } from '@angular/core';
import {
  TOAST_KIND,
  ToastService,
  type ReaderMarkActivation,
  type ReaderSelection,
} from '@shelfmark/ui';
import { Translate } from '../../../../core/i18n/translate.service';
import { NotebookActionsService } from '../../notebook/services/notebook-actions.service';
import { NotebookService } from '../../notebook/services/notebook.service';
import { NOTEBOOK_TAB } from '../../notebook/models/notebook-tab.const';
import { SELECTION_FAILURE } from '../models/selection-failure.const';
import type { SelectionFailure } from '../models/selection-failure.type';
import { selectToastKey } from '../utils/selection-toast-key';
import { selectionToRange } from '../utils/selection-to-range';
import { HighlightsStore } from './highlights.store';

/**
 * What the selection toolbar does (Reader next, `Main` and `PhoneSelect`): Highlight saves the
 * selected passage and offers Undo, Note saves it and opens the Notebook on its note editor,
 * Copy copies the passage. A click on a mark opens the Notebook on it. The selection itself is
 * what `ui-reader` reports; this service maps it onto the canonical text (`selectionToRange`).
 */
@Service({ autoProvided: false })
export class HighlightSelectionService {
  private readonly doc = inject(DOCUMENT);
  private readonly store = inject(HighlightsStore);
  private readonly notebook = inject(NotebookService);
  private readonly actions = inject(NotebookActionsService);
  private readonly toasts = inject(ToastService);
  private readonly translate = inject(Translate);

  /** The current selection of the article text, `null` when there is none. */
  readonly selection = signal<ReaderSelection | null>(null);

  select(selection: ReaderSelection): void {
    this.selection.set(selection);
  }

  clear(): void {
    this.selection.set(null);
  }

  /** Esc in the toolbar: drops the selection too. */
  dismiss(): void {
    this.doc.getSelection()?.removeAllRanges();
    this.clear();
  }

  async highlight(): Promise<void> {
    await this.save(false);
  }

  async note(): Promise<void> {
    await this.save(true);
  }

  async copy(): Promise<void> {
    const selection = this.selection();
    if (selection) {
      await this.actions.copyPassage(selection.text);
      this.dismiss();
    }
  }

  /** A mark was clicked: the Notebook opens on its highlight. */
  openMark(activation: ReaderMarkActivation): void {
    this.store.setActive(activation.id);
    this.notebook.show(NOTEBOOK_TAB.Highlights, 'panel');
  }

  private async save(withNote: boolean): Promise<void> {
    const selection = this.selection();
    const canonical = this.store.canonical();
    if (!selection || !canonical) {
      return;
    }
    const mapping = selectionToRange(selection, canonical, this.store.placed());
    this.dismiss();
    if (!mapping.ok) {
      this.refuse(mapping.reason, mapping.overlapId);
      return;
    }
    const linkId = this.store.linkId();
    const created = await this.store.create(mapping.request, { undo: !withNote });
    // The person moved on to another link while it was saving: leave the new page alone.
    if (created && withNote && this.store.linkId() === linkId) {
      this.store.setActive(created.id);
      this.notebook.show(NOTEBOOK_TAB.Highlights);
      this.notebook.edit(created.id);
    }
  }

  private refuse(reason: SelectionFailure, overlapId: string | null): void {
    if (reason === SELECTION_FAILURE.Overlap && overlapId !== null) {
      this.store.setActive(overlapId);
      this.notebook.show(NOTEBOOK_TAB.Highlights, 'panel');
    }
    this.toasts.show({
      kind: reason === SELECTION_FAILURE.Overlap ? TOAST_KIND.Info : TOAST_KIND.Warn,
      title: this.translate.t(selectToastKey(reason)),
    });
  }
}
