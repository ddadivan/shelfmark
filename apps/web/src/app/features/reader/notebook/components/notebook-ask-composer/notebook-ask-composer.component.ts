import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ARTICLE_ASK_LIMIT, ASK_PERIOD } from '@shelfmark/contracts';
import { AiLineComponent, ButtonComponent, TextareaComponent } from '@shelfmark/ui';
import { LocaleService } from '../../../../../core/i18n/locale.service';
import { FocusWhenDirective } from '../../../../../core/layout/directives/focus-when.directive';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { AiSettingsStore } from '../../../../ai/services/ai-settings.store';
import { aiResetDate } from '../../../../ai/utils/ai-reset-date';
import { ArticleAskStore } from '../../../ask/services/article-ask.store';
import { articleAskAllowanceLine } from '../../../ask/utils/article-ask-allowance-line';
import { NotebookService } from '../../services/notebook.service';

/**
 * The question field under the article chat (Notebook › Ask): the field with the send button
 * inside (Stop while an answer streams), the "About: ..." chip of a selected passage above it, and
 * the real allowance under it ("4 of 5 questions left this month", on a desktop and a tablet with
 * "· shared with Ask your shelf"). The field's accessible name is "Ask about this article"; the
 * placeholder is only a hint. Disabled while an answer streams; with no questions left the field
 * gives way to the limit line. Enter asks, Shift+Enter adds a line. Focus goes into the field when
 * a selection asked (`NotebookService.focusTarget`) and back into it after an answer it started.
 */
@Component({
  selector: 'app-notebook-ask-composer',
  imports: [TranslocoPipe, AiLineComponent, ButtonComponent, FocusWhenDirective, TextareaComponent],
  templateUrl: './notebook-ask-composer.component.html',
  styleUrl: './notebook-ask-composer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookAskComposerComponent {
  protected readonly store = inject(ArticleAskStore);
  protected readonly viewport = inject(ViewportService);
  private readonly settings = inject(AiSettingsStore);
  private readonly notebook = inject(NotebookService);
  private readonly locale = inject(LocaleService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** The composer had focus when the streaming question was sent. */
  private readonly refocus = signal(false);

  protected readonly text = signal('');
  protected readonly QUESTION_MAX = ARTICLE_ASK_LIMIT.QuestionMax;
  protected readonly QUESTION_MIN = ARTICLE_ASK_LIMIT.QuestionMin;
  /** No questions left in the day or month: the field gives way to the limit line. */
  protected readonly limited = computed(
    () => !this.store.streaming() && this.settings.askAllowance()?.questionsLeft === 0,
  );
  protected readonly limitLine = computed(() => {
    const allowance = this.settings.askAllowance();
    if (allowance === null) {
      return null;
    }
    this.locale.lang();
    const date = aiResetDate(allowance.resetsOn);
    return {
      key: allowance.period === ASK_PERIOD.Day ? 'articleAsk.limit.day' : 'articleAsk.limit.month',
      params: { date: date === null ? '' : this.locale.formatDate(date) },
    };
  });
  /** "4 of 5 questions left this month" once the allowance is known. */
  protected readonly left = computed(() => {
    const allowance = this.settings.askAllowance();
    const tier = this.settings.response()?.entitlements.aiTier ?? null;
    return allowance ? articleAskAllowanceLine(allowance, tier) : null;
  });
  /** The question is longer than the API takes (white space collapsed, like the API). */
  protected readonly tooLong = computed(
    () => this.text().trim().replace(/\s+/gu, ' ').length > ARTICLE_ASK_LIMIT.QuestionMax,
  );
  protected readonly canSend = computed(
    () =>
      !this.store.streaming() &&
      !this.limited() &&
      !this.tooLong() &&
      this.text().trim().length >= ARTICLE_ASK_LIMIT.QuestionMin,
  );
  /** Focus goes into the field: a selection asked, or the answer it sent has ended. */
  protected readonly focusNow = computed(
    () => this.notebook.focusTarget() === 'composer' || (this.refocus() && !this.store.streaming()),
  );

  constructor() {
    // The request was met by the field: it is spent.
    effect(() => {
      if (this.notebook.focusTarget() === 'composer') {
        untracked(() => queueMicrotask(() => this.notebook.focusTarget.set(null)));
      }
    });
  }

  /** Why Send is off while there is text: a hint under the field, `null` when it is on or empty. */
  protected readonly sendHint = computed(() => {
    if (this.tooLong()) {
      return 'articleAsk.tooLong';
    }
    const length = this.text().trim().length;
    return length > 0 && length < ARTICLE_ASK_LIMIT.QuestionMin ? 'articleAsk.tooShort' : null;
  });

  /** Enter asks; Shift+Enter (and Enter while an input method composes) adds a line. */
  protected onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (!key.shiftKey && !key.isComposing) {
      this.send(event);
    }
  }

  protected send(event?: Event): void {
    event?.preventDefault();
    if (!this.canSend()) {
      return;
    }
    const hadFocus = this.host.nativeElement.contains(
      this.host.nativeElement.ownerDocument.activeElement,
    );
    if (this.store.ask(this.text())) {
      this.text.set('');
      this.refocus.set(hadFocus && this.store.streaming());
    }
  }
}
