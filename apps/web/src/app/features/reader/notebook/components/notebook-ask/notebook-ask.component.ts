import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ChipComponent, EmptyStateComponent, ReducedMotion } from '@shelfmark/ui';
import { activeLang } from '../../../../../core/i18n/active-lang';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { AiSettingsStore } from '../../../../ai/services/ai-settings.store';
import { ARTICLE_ASK_ENTRY_STATE } from '../../../ask/models/article-ask-entry-state.const';
import { ARTICLE_ASK_STARTER_KEYS } from '../../../ask/models/article-ask-starter-keys.const';
import { ArticleAskActionsService } from '../../../ask/services/article-ask-actions.service';
import { ArticleAskStore } from '../../../ask/services/article-ask.store';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import { NotebookService } from '../../services/notebook.service';
import { NotebookAskComposerComponent } from '../notebook-ask-composer/notebook-ask-composer.component';
import { NotebookAskEntryComponent } from '../notebook-ask-entry/notebook-ask-entry.component';

/**
 * The Ask tab of the Notebook (Reader next, `Ask` and `PhoneAsk` boards): questions about the
 * saved copy of this article and their answers, starter chips under the last answer (or an empty
 * chat) and the composer at the bottom. A `¶N` citation scrolls the Reader to that paragraph and
 * flashes it; on a phone the sheet closes first so the paragraph shows. Without a saved copy there
 * is nothing to ask about and the tab says so. Each new question scrolls to the top of the list.
 */
@Component({
  selector: 'app-notebook-ask',
  imports: [
    TranslocoPipe,
    ChipComponent,
    EmptyStateComponent,
    NotebookAskComposerComponent,
    NotebookAskEntryComponent,
  ],
  templateUrl: './notebook-ask.component.html',
  styleUrl: './notebook-ask.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookAskComponent {
  protected readonly store = inject(ArticleAskStore);
  protected readonly actions = inject(ArticleAskActionsService);
  private readonly notebook = inject(NotebookService);
  private readonly highlights = inject(HighlightsStore);
  private readonly settings = inject(AiSettingsStore);
  private readonly viewport = inject(ViewportService);
  private readonly transloco = inject(TranslocoService);
  private readonly motion = inject(ReducedMotion);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The article has a saved copy (the Reader got its text): without one there is nothing to ask. */
  protected readonly hasCopy = computed(() => this.highlights.canonical() !== null);
  /** The starter questions, translated (re-built on a language switch). */
  protected readonly starters = computed(() => {
    activeLang();
    return ARTICLE_ASK_STARTER_KEYS.map((key) => this.transloco.translate(key));
  });
  /** Starters show on an empty chat and under a finished last answer, while a question can be asked. */
  protected readonly showStarters = computed(() => {
    const last = this.store.entries().at(-1);
    return (
      !this.store.streaming() &&
      this.settings.askAllowance()?.questionsLeft !== 0 &&
      (last === undefined || last.state === ARTICLE_ASK_ENTRY_STATE.Done)
    );
  });

  constructor() {
    let count = this.store.entries().length;
    effect(() => {
      const next = this.store.entries().length;
      if (next > count) {
        afterNextRender(() => this.revealLatest(), { injector: this.injector });
      }
      count = next;
    });
  }

  /** A `¶N` citation: the Reader scrolls to the paragraph and flashes it. */
  protected cite(block: number): void {
    if (this.viewport.phone()) {
      // The sheet covers the article: close it so the paragraph shows.
      this.notebook.close(true);
    }
    this.notebook.flash(block);
  }

  /**
   * Scrolls the newest question to the top of the chat list: only that container moves (never the
   * preview header or the tabs, which `scrollIntoView` would scroll out of view).
   */
  private revealLatest(): void {
    const host = this.host.nativeElement;
    const area = host.querySelector<HTMLElement>('.notebook-ask__scroll');
    const latest = [...host.querySelectorAll<HTMLElement>('app-notebook-ask-entry')].at(-1);
    if (!area || !latest || typeof area.scrollTo !== 'function') {
      return;
    }
    const top =
      latest.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop;
    area.scrollTo({ top, behavior: this.motion.reduced() ? 'auto' : 'smooth' });
  }
}
