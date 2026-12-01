import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ASK_ERROR_REASON, ASK_PERIOD } from '@shelfmark/contracts';
import {
  AiLineComponent,
  BUTTON_SIZE,
  ButtonComponent,
  STREAMING_CITE_STYLE,
  StreamingAnswerComponent,
  type StreamingCiteLabel,
} from '@shelfmark/ui';
import { LocaleService } from '../../../../../core/i18n/locale.service';
import { Translate } from '../../../../../core/i18n/translate.service';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { aiResetDate } from '../../../../ai/utils/ai-reset-date';
import { ARTICLE_ASK_CLIENT_REASON } from '../../../ask/models/article-ask-client-reason.const';
import { ARTICLE_ASK_ENTRY_STATE } from '../../../ask/models/article-ask-entry-state.const';
import type { ArticleAskEntry } from '../../../ask/models/article-ask-entry.interface';

/**
 * One question of the article chat (Notebook › Ask, `Ask` board): the "About" line when it came
 * from a selection, the question, the answer with its `¶N` citations (`ui-streaming-answer`) and,
 * once it is complete, Copy, Add to digest and Save as note; or the line that stands in for an
 * answer (limit, error) with Try again when the question was not counted. A citation emits its
 * paragraph number; the tab scrolls the article to it. The words never blame the person.
 */
@Component({
  selector: 'app-notebook-ask-entry',
  imports: [TranslocoPipe, AiLineComponent, ButtonComponent, StreamingAnswerComponent],
  templateUrl: './notebook-ask-entry.component.html',
  styleUrl: './notebook-ask-entry.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookAskEntryComponent {
  readonly entry = input.required<ArticleAskEntry>();
  /** "Try again" on a question that did not count. */
  readonly retry = output<void>();
  /** A `¶N` citation was pressed: the paragraph number. */
  readonly cited = output<number>();
  readonly copyRequested = output<void>();
  readonly digestRequested = output<void>();
  readonly noteRequested = output<void>();

  protected readonly CITE_STYLE = STREAMING_CITE_STYLE.Paragraph;
  private readonly translate = inject(Translate);
  private readonly locale = inject(LocaleService);
  protected readonly viewport = inject(ViewportService);
  /** 44px targets on a phone. */
  protected readonly size = computed(() =>
    this.viewport.phone() ? BUTTON_SIZE.Lg : BUTTON_SIZE.Sm,
  );

  protected readonly citeLabel: StreamingCiteLabel = (n) =>
    this.translate.t('articleAsk.cite', { n });
  protected readonly streaming = computed(
    () => this.entry().state === ARTICLE_ASK_ENTRY_STATE.Streaming,
  );
  /** The answer block shows: streaming, or text arrived. */
  protected readonly answered = computed(
    () => this.streaming() || this.entry().segments.length > 0,
  );
  /** The finished answer has something to copy, add and save. */
  protected readonly complete = computed(
    () => this.entry().state === ARTICLE_ASK_ENTRY_STATE.Done && this.entry().segments.length > 0,
  );
  /** Before the first word: "Reading the article…". */
  protected readonly status = computed(() =>
    this.streaming() && this.entry().segments.length === 0
      ? this.translate.t('articleAsk.reading')
      : null,
  );
  /** The line in place of an answer: the limit or an error. */
  protected readonly line = computed((): { key: string; params: Record<string, string> } | null => {
    const entry = this.entry();
    switch (entry.state) {
      case ARTICLE_ASK_ENTRY_STATE.Limit: {
        // Re-read on a language switch.
        this.locale.lang();
        const date = aiResetDate(entry.allowance?.resetsOn ?? '');
        return {
          key:
            entry.allowance?.period === ASK_PERIOD.Day
              ? 'articleAsk.limit.day'
              : 'articleAsk.limit.month',
          params: { date: date === null ? '' : this.locale.formatDate(date) },
        };
      }
      case ARTICLE_ASK_ENTRY_STATE.Error:
        return { key: this.errorKey(), params: {} };
      default:
        return null;
    }
  });
  /** "Try again" is offered for an error that was not counted, unless trying again cannot help. */
  protected readonly canRetry = computed(() => {
    const entry = this.entry();
    return (
      entry.state === ARTICLE_ASK_ENTRY_STATE.Error &&
      !entry.counted &&
      entry.reason !== ASK_ERROR_REASON.Off &&
      entry.reason !== ARTICLE_ASK_CLIENT_REASON.NoCopy
    );
  });

  private errorKey(): string {
    const entry = this.entry();
    switch (entry.reason) {
      case ARTICLE_ASK_CLIENT_REASON.RateLimited:
        return 'ai.ask.rateLimited';
      case ARTICLE_ASK_CLIENT_REASON.NoCopy:
        return 'articleAsk.noCopy.line';
      case ASK_ERROR_REASON.Busy:
        return 'ai.ask.busy';
      case ASK_ERROR_REASON.Rejected:
        return 'ai.ask.rejected';
      case ASK_ERROR_REASON.Off:
        return 'ai.ask.off';
      default:
        return entry.counted ? 'articleAsk.error.counted' : 'ai.ask.error';
    }
  }
}
