import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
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
  BUTTON_SIZE,
  FluidHoverDirective,
} from '@shelfmark/ui';
import { HIGHLIGHT_ORIGIN } from '@shelfmark/contracts';
import { FocusWhenDirective } from '../../../../../core/layout/directives/focus-when.directive';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { LocaleService } from '../../../../../core/i18n/locale.service';
import { DigestActionsService } from '../../../digest/services/digest-actions.service';
import type { PlacedHighlight } from '../../../highlights/models/placed-highlight.interface';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import type { NotebookSource } from '../../models/notebook-source.interface';
import { ShareHighlightsActions } from '../../../share/services/share-highlights-actions.service';
import { NotebookActionsService } from '../../services/notebook-actions.service';
import { NotebookService } from '../../services/notebook.service';
import { NoteEditorComponent } from '../note-editor/note-editor.component';

/**
 * The Highlights tab (Reader next, `Highlights` board): every highlight with its note in reading
 * order, then the group "Not in the current copy" for those the page no longer holds; the item
 * menu has Edit note, Copy as quote, Add to digest (ticks the passage in the Digest) and Remove; the footer
 * has Share with highlights (the Share dialog) and Copy all.
 * Choosing a passage scrolls the article to it.
 */
@Component({
  selector: 'app-notebook-highlights',
  imports: [
    FluidHoverDirective,
    TranslocoPipe,
    ButtonComponent,
    EmptyStateComponent,
    FocusWhenDirective,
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
  protected readonly digest = inject(DigestActionsService);
  private readonly sharing = inject(ShareHighlightsActions);
  protected readonly HIGHLIGHT_ORIGIN = HIGHLIGHT_ORIGIN;
  protected readonly viewport = inject(ViewportService);
  /** 44px targets on a phone: the icon buttons and the footer grow one size. */
  protected readonly iconSize = computed(() =>
    this.viewport.phone() ? BUTTON_SIZE.Lg : BUTTON_SIZE.Sm,
  );
  protected readonly footSize = computed(() =>
    this.viewport.phone() ? BUTTON_SIZE.Lg : BUTTON_SIZE.Md,
  );
  /** Only the person's own passages can be shared. */
  protected readonly canShare = computed(() =>
    this.store.items().some((item) => item.origin === HIGHLIGHT_ORIGIN.Own),
  );
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);

  constructor() {
    // Focus went to the active highlight (a mark was clicked): the request is spent.
    effect(() => {
      if (this.notebook.focusTarget() === 'panel') {
        untracked(() => queueMicrotask(() => this.notebook.focusTarget.set(null)));
      }
    });
  }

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

  /** Share with highlights: the dialog picks among the own passages of this article. */
  protected share(): void {
    const linkId = this.store.linkId();
    if (linkId !== null) {
      void this.sharing.open(linkId, this.source().title);
    }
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
