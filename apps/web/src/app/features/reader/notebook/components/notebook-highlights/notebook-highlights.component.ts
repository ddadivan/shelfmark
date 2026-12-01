import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ButtonComponent,
  EmptyStateComponent,
  HighlightCardComponent,
  MenuComponent,
  MenuItemComponent,
  MenuSeparatorComponent,
  MenuTriggerDirective,
  ProgressBarComponent,
} from '@shelfmark/ui';
import { HIGHLIGHT_ORIGIN } from '@shelfmark/contracts';
import { LocaleService } from '../../../../../core/i18n/locale.service';
import type { PlacedHighlight } from '../../../highlights/models/placed-highlight.interface';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import type { NotebookSource } from '../../models/notebook-source.interface';
import { NotebookActionsService } from '../../services/notebook-actions.service';
import { NotebookService } from '../../services/notebook.service';
import { NoteEditorComponent } from '../note-editor/note-editor.component';

/**
 * The Highlights tab (Reader next, `Highlights` board): every highlight with its note in reading
 * order, then the group "Not in the current copy" for those the page no longer holds; the item
 * menu has Edit note, Copy as quote, Add to digest (not built yet, disabled) and Remove; the footer
 * has Share with highlights (disabled until the share dialog exists, share-web) and Copy all.
 * Choosing a passage scrolls the article to it.
 */
@Component({
  selector: 'app-notebook-highlights',
  imports: [
    TranslocoPipe,
    ButtonComponent,
    EmptyStateComponent,
    HighlightCardComponent,
    MenuComponent,
    MenuItemComponent,
    MenuSeparatorComponent,
    MenuTriggerDirective,
    NgTemplateOutlet,
    NoteEditorComponent,
    ProgressBarComponent,
  ],
  templateUrl: './notebook-highlights.component.html',
  styleUrl: './notebook-highlights.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookHighlightsComponent {
  readonly source = input.required<NotebookSource>();

  protected readonly store = inject(HighlightsStore);
  protected readonly notebook = inject(NotebookService);
  protected readonly actions = inject(NotebookActionsService);
  protected readonly HIGHLIGHT_ORIGIN = HIGHLIGHT_ORIGIN;
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);

  /** "Paragraph 5 · Nov 30" (no paragraph for an orphaned one). */
  protected meta(entry: PlacedHighlight): string {
    // Re-read on a language switch (`translate` is not reactive).
    this.locale.lang();
    const { blockNumber, createdAt } = entry.highlight;
    const date = this.locale.formatDate(createdAt);
    return blockNumber === null
      ? date
      : this.transloco.translate('highlights.item.meta', { number: blockNumber, date });
  }

  protected from(entry: PlacedHighlight): string | null {
    this.locale.lang();
    const { fromName, origin } = entry.highlight;
    if (origin !== HIGHLIGHT_ORIGIN.Received) {
      return null;
    }
    return fromName === null
      ? this.transloco.translate('highlights.item.fromSomeone')
      : this.transloco.translate('highlights.item.from', { name: fromName });
  }

  protected goTo(entry: PlacedHighlight): void {
    this.store.setActive(entry.highlight.id);
    if (entry.range) {
      this.notebook.scrollTo(entry.range.start);
    }
  }

  protected async saveNote(id: string, note: string): Promise<void> {
    this.notebook.edit(null);
    await this.store.updateNote(id, note);
  }

  /** The id is the server's, not an optimistic one that is still on its way. */
  protected pending(id: string): boolean {
    return id.startsWith('pending-');
  }
}
