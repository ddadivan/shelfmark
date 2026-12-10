import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { HIGHLIGHT_SORT, type HighlightListItem } from '@shelfmark/contracts';
import {
  ButtonComponent,
  EmptyStateComponent,
  HighlightCardComponent,
  InputComponent,
  LoadMoreComponent,
  SegmentedControlComponent,
  SkeletonComponent,
  SKELETON_SHAPE,
  type SegmentedOption,
  FluidHoverDirective,
  ScrollTopComponent,
} from '@shelfmark/ui';
import { LocaleService } from '../../core/i18n/locale.service';
import { Translate } from '../../core/i18n/translate.service';
import { APP_PATH } from '../../models/app-path.const';
import { SORT_QUERY_PARAM } from '../links/models/sort-query-param.const';
import { SEARCH_QUERY_PARAM } from '../links/models/search-query-param.const';
import { parseSearchQuery } from '../links/utils/search-query';
import { SEARCH_DEBOUNCE_MS } from '../search/models/search-debounce-ms.const';
import { HighlightsGroupComponent } from './components/highlights-group/highlights-group.component';
import { HighlightsPage } from './services/highlights-page.service';
import { HighlightsSummary } from './services/highlights-summary.store';
import { highlightOpenParams } from './utils/highlight-open-params';

/**
 * `/highlights` (Reader next, `AllHighlights` board): everything the person marked, by article
 * (default) or newest first, with a search over the passages and notes. A passage opens its
 * article at that place. No export here. `?q=` and `?sort=newest` keep the view in the URL.
 */
@Component({
  selector: 'app-highlights-page',
  imports: [
    ScrollTopComponent,
    FluidHoverDirective,
    TranslocoPipe,
    ButtonComponent,
    EmptyStateComponent,
    HighlightCardComponent,
    HighlightsGroupComponent,
    InputComponent,
    LoadMoreComponent,
    SegmentedControlComponent,
    SkeletonComponent,
  ],
  providers: [HighlightsPage],
  templateUrl: './highlights.page.html',
  styleUrl: './highlights.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class HighlightsPageComponent {
  /** From the query (`?q=`): the search words. */
  readonly q = input<unknown>();
  /** From the query (`?sort=newest`): newest first; anything else is by article. */
  readonly sort = input<unknown>();

  protected readonly page = inject(HighlightsPage);
  protected readonly summary = inject(HighlightsSummary);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly translate = inject(Translate);
  private readonly locale = inject(LocaleService);
  private readonly i18n = toSignal(this.transloco.events$, { initialValue: undefined });
  private readonly now = Date.now();
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly SKELETON_SHAPE = SKELETON_SHAPE;
  protected readonly HIGHLIGHT_SORT = HIGHLIGHT_SORT;
  protected readonly skeletons = [0, 1, 2];
  protected readonly linksPath = ['/', APP_PATH.Links];

  private readonly query = computed(() => parseSearchQuery(this.q()));
  protected readonly sortValue = computed(() =>
    this.sort() === HIGHLIGHT_SORT.Newest ? HIGHLIGHT_SORT.Newest : HIGHLIGHT_SORT.Article,
  );
  /** What the field shows: the URL's search, until the person types. */
  protected readonly text = linkedSignal(() => this.query());

  protected readonly sortOptions = computed<SegmentedOption[]>(() => {
    this.i18n();
    const t = (key: string) => this.transloco.translate(`highlights.page.sort.${key}`);
    return [
      { value: HIGHLIGHT_SORT.Article, label: t('article') },
      { value: HIGHLIGHT_SORT.Newest, label: t('newest') },
    ];
  });

  protected readonly lead = computed(() => {
    this.i18n();
    this.locale.lang();
    const total = this.summary.highlights();
    if (!this.summary.loaded()) {
      return '';
    }
    if (total === 0) {
      return this.translate.t('highlights.page.leadEmpty');
    }
    return this.translate.t('highlights.page.lead', {
      passages: this.translate.plural('highlights.page.passages', total),
      articles: this.translate.plural('highlights.page.articlesCount', this.summary.articles()),
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    void this.summary.load();
    effect(() => {
      const sort = this.sortValue();
      const q = this.query();
      untracked(() => void this.page.show(sort, q));
    });
  }

  /** The field: the URL follows `SEARCH_DEBOUNCE_MS` after the last keystroke (no history entry). */
  protected typed(value: string): void {
    this.text.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.router.navigate([], {
        queryParams: { [SEARCH_QUERY_PARAM]: parseSearchQuery(value) || null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }, SEARCH_DEBOUNCE_MS);
  }

  protected chooseSort(value: string): void {
    // A search still waiting for its debounce goes into the same navigation.
    clearTimeout(this.timer);
    void this.router.navigate([], {
      queryParams: {
        [SORT_QUERY_PARAM]: value === HIGHLIGHT_SORT.Newest ? value : null,
        [SEARCH_QUERY_PARAM]: parseSearchQuery(this.text()) || null,
      },
      queryParamsHandling: 'merge',
    });
  }

  protected open(linkId: string, highlightId: string): void {
    void this.router.navigate(this.linksPath, {
      queryParams: highlightOpenParams(linkId, highlightId),
    });
  }

  protected when(item: HighlightListItem): string {
    this.locale.lang();
    return this.locale.formatSaved(item.createdAt, this.now);
  }

  protected meta(item: HighlightListItem): string {
    return `${item.link.title} · ${this.when(item)}`;
  }

  protected quote(item: HighlightListItem): string {
    this.locale.lang();
    return this.translate.t('highlights.page.openAtPlace', { text: item.text });
  }

  protected clearSearch(): void {
    clearTimeout(this.timer);
    this.text.set('');
    void this.router.navigate([], {
      queryParams: { [SEARCH_QUERY_PARAM]: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected goToLinks(): void {
    void this.router.navigate(this.linksPath);
  }

  protected retry(): void {
    void this.page.show(this.sortValue(), this.query());
  }
}
