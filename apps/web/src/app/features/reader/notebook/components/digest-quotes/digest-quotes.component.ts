import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DIGEST_LIMIT, HIGHLIGHT_ORIGIN } from '@shelfmark/contracts';
import { CheckboxComponent } from '@shelfmark/ui';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import { DigestStore } from '../../../digest/services/digest.store';
import { fitText } from '../../../utils/fit-text';

/** Characters of a highlight the tick row shows. */
const LABEL_MAX = 160;

/** An id the server has not given yet (an optimistic highlight): it cannot be quoted. */
const PENDING_PREFIX = 'pending-';

/**
 * "Quotes from your highlights" (Notebook › Digest): the person's own highlights of the article
 * with a tick each; the ticked ones are part of the Digest (at most `DIGEST_LIMIT.QuotesMax`).
 * Nothing shows without highlights.
 */
@Component({
  selector: 'app-digest-quotes',
  imports: [TranslocoPipe, CheckboxComponent],
  templateUrl: './digest-quotes.component.html',
  styleUrl: './digest-quotes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DigestQuotesComponent {
  protected readonly store = inject(DigestStore);
  private readonly highlights = inject(HighlightsStore);
  protected readonly QUOTES_MAX = DIGEST_LIMIT.QuotesMax;

  /** Own highlights with their id on the server, in reading order, orphaned ones last. */
  protected readonly options = computed(() =>
    this.highlights
      .items()
      .filter((item) => item.origin === HIGHLIGHT_ORIGIN.Own && !item.id.startsWith(PENDING_PREFIX))
      .map((item) => ({ id: item.id, label: `“${fitText(item.text, LABEL_MAX)}”` })),
  );
  protected readonly ticked = computed(() => new Set(this.store.quoteIds()));
}
