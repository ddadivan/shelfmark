import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ASK_PERIOD, DIGEST_KIND, DIGEST_LIMIT, type DigestKind } from '@shelfmark/contracts';
import {
  AiLineComponent,
  BUTTON_SIZE,
  ButtonComponent,
  ChipComponent,
  ProgressBarComponent,
  SwitchComponent,
  TextareaComponent,
  TooltipDirective,
} from '@shelfmark/ui';
import { LocaleService } from '../../../../../core/i18n/locale.service';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { AiSettingsStore } from '../../../../ai/services/ai-settings.store';
import { aiResetDate } from '../../../../ai/utils/ai-reset-date';
import { DIGEST_LOAD_STATE } from '../../../digest/models/digest-load-state.const';
import { DIGEST_NOTICE } from '../../../digest/models/digest-notice.const';
import { DigestActionsService } from '../../../digest/services/digest-actions.service';
import { DigestStore } from '../../../digest/services/digest.store';
import { digestTitleKey } from '../../../digest/utils/digest-title-key';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import { DigestPointsComponent } from '../digest-points/digest-points.component';
import { DigestQuotesComponent } from '../digest-quotes/digest-quotes.component';

/**
 * The Digest tab of the Notebook (Reader next, `Digest` board): the kind chips (Key points,
 * Summary, Action steps, Terms, Questions, My goal… with its own field), Draft with AI / Draft
 * again, the editable points, the quotes from the highlights, the "Show on the shared page" switch
 * with "Share with highlights", and the footer with Save to card, Copy as text and the "Saved"
 * mark. Draft needs a saved copy of the article; a draft that did not come (failed, no questions
 * left, another question running) says so in one quiet line and never counts. The share controls
 * are disabled placeholders until the share dialog exists (share-web): one share per article
 * carries `showDigest` (ADR 0063 section 7).
 */
@Component({
  selector: 'app-notebook-digest',
  imports: [
    TranslocoPipe,
    AiLineComponent,
    ButtonComponent,
    ChipComponent,
    DigestPointsComponent,
    DigestQuotesComponent,
    ProgressBarComponent,
    SwitchComponent,
    TextareaComponent,
    TooltipDirective,
  ],
  templateUrl: './notebook-digest.component.html',
  styleUrl: './notebook-digest.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookDigestComponent {
  protected readonly store = inject(DigestStore);
  protected readonly actions = inject(DigestActionsService);
  private readonly highlights = inject(HighlightsStore);
  private readonly settings = inject(AiSettingsStore);
  private readonly locale = inject(LocaleService);
  private readonly viewport = inject(ViewportService);
  protected readonly KINDS: readonly DigestKind[] = Object.values(DIGEST_KIND);
  protected readonly DIGEST_KIND = DIGEST_KIND;
  protected readonly DIGEST_LOAD_STATE = DIGEST_LOAD_STATE;
  protected readonly GOAL_MAX = DIGEST_LIMIT.GoalMax;
  /** 44px targets on a phone. */
  protected readonly size = computed(() =>
    this.viewport.phone() ? BUTTON_SIZE.Lg : BUTTON_SIZE.Sm,
  );
  protected readonly footSize = computed(() =>
    this.viewport.phone() ? BUTTON_SIZE.Lg : BUTTON_SIZE.Md,
  );

  /** Draft with AI needs Ask on and a saved copy to draft from. */
  protected readonly canAskAi = computed(
    () => this.settings.askOn() && this.highlights.canonical() !== null,
  );
  /** The quiet line for the last draft that did not come, `null` when there is none. */
  protected readonly notice = computed(
    (): { key: string; params: Record<string, string> } | null => {
      // Re-read on a language switch.
      this.locale.lang();
      switch (this.store.notice()) {
        case DIGEST_NOTICE.Failed:
          return { key: 'digest.notice.failed', params: {} };
        case DIGEST_NOTICE.Busy:
          return { key: 'ai.ask.busy', params: {} };
        case DIGEST_NOTICE.Off:
          return { key: 'ai.ask.off', params: {} };
        case DIGEST_NOTICE.NoCopy:
          return { key: 'digest.notice.noCopy', params: {} };
        case DIGEST_NOTICE.Quota: {
          const allowance = this.settings.askAllowance();
          const date = allowance ? aiResetDate(allowance.resetsOn) : null;
          return allowance
            ? {
                key:
                  allowance.period === ASK_PERIOD.Day
                    ? 'digest.notice.quotaDay'
                    : 'digest.notice.quotaMonth',
                params: { date: date === null ? '' : this.locale.formatDate(date) },
              }
            : { key: 'digest.notice.quota', params: {} };
        }
        default:
          return null;
      }
    },
  );

  constructor() {
    // The stored Digest is read once the tab shows (again for another link).
    effect(() => {
      this.store.linkId();
      untracked(() => void this.store.ensureLoaded());
    });
  }

  /** The title over the points: the chosen kind. */
  protected readonly titleKey = computed(() => digestTitleKey(this.store.kind()));

  protected pressed(kind: DigestKind): boolean {
    return this.store.kind() === kind;
  }
}
