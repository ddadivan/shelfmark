import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { HighlightListItem } from '@shelfmark/contracts';
import {
  FaviconComponent,
  HIGHLIGHT_VARIANT,
  HighlightComponent,
  IconComponent,
  FluidHoverDirective,
} from '@shelfmark/ui';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { APP_PATH } from '../../../../models/app-path.const';
import { HighlightsSearchService } from '../../../highlights/services/highlights-search.service';
import { highlightOpenParams } from '../../../highlights/utils/highlight-open-params';

/**
 * "In your highlights" under the search title (Reader next, `Search` board): the newest few
 * highlights whose passage or note has every word of the search, each on the sage with the matches
 * bold and underlined, its note and its article, and "Show all in Highlights". A row opens the
 * article at that place. Renders nothing while nothing matches. Inside the library page (it asks
 * its own `HighlightsSearchService` for the page's search text).
 */
@Component({
  selector: 'app-search-highlights',
  imports: [
    FluidHoverDirective,
    TranslocoPipe,
    RouterLink,
    FaviconComponent,
    HighlightComponent,
    IconComponent,
  ],
  providers: [HighlightsSearchService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search-highlights.component.html',
  styleUrl: './search-highlights.component.scss',
})
export class SearchHighlightsComponent {
  /** The search text of the feed (normalised `?q=`). */
  readonly query = input.required<string>();

  protected readonly search = inject(HighlightsSearchService);
  private readonly locale = inject(LocaleService);
  private readonly now = Date.now();
  protected readonly VARIANT = HIGHLIGHT_VARIANT;
  protected readonly linksPath = ['/', APP_PATH.Links];
  protected readonly highlightsPath = ['/', APP_PATH.Highlights];
  /** "3", or "3+" when more match than shown. */
  protected readonly countLabel = computed(
    () => `${this.search.items().length}${this.search.more() ? '+' : ''}`,
  );
  protected readonly highlightsParams = computed(() => ({ q: this.query() }));

  constructor() {
    this.search.connect(this.query);
  }

  protected params(item: HighlightListItem): Record<string, string> {
    return highlightOpenParams(item.link.id, item.id);
  }

  protected letter(item: HighlightListItem): string {
    return item.link.host.charAt(0).toLocaleUpperCase() || '?';
  }

  protected when(item: HighlightListItem): string {
    this.locale.lang();
    return this.locale.formatSaved(item.createdAt, this.now);
  }
}
