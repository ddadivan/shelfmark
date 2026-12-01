import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { HIGHLIGHT_SORT, type HighlightListQuery, type HighlightSort } from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { HIGHLIGHTS_API } from '../../reader/highlights/models/highlights-api.const';
import { HIGHLIGHTS_LIBRARY_API } from '../models/highlights-library-api.const';
import { HIGHLIGHTS_PAGE_LIMIT } from '../models/highlights-page-limit.const';
import type { HighlightsPageState } from '../models/highlights-page-state.interface';
import { highlightWords, matchesWords } from '../utils/highlight-words';

const INITIAL: HighlightsPageState = {
  sort: HIGHLIGHT_SORT.Article,
  q: '',
  groups: [],
  items: [],
  nextCursor: null,
  loaded: false,
  loadingMore: false,
  failed: false,
  expanded: {},
};

/**
 * The data of the Highlights page (Reader next, `AllHighlights` board; page-scoped): the groups
 * by article or the newest-first list for a search, a page at a time (`more`), and "+N more" of one
 * article, read from that link's own list and cut to the search words. A newer `show` drops the
 * answer of an older one.
 */
@Service({ autoProvided: false })
export class HighlightsPage {
  private readonly api = inject(HIGHLIGHTS_LIBRARY_API);
  private readonly linkApi = inject(HIGHLIGHTS_API);
  private readonly state = signal<HighlightsPageState>(INITIAL);
  private generation = 0;

  readonly sort = computed(() => this.state().sort);
  readonly q = computed(() => this.state().q);
  readonly groups = computed(() => this.state().groups);
  readonly items = computed(() => this.state().items);
  readonly loaded = computed(() => this.state().loaded);
  readonly failed = computed(() => this.state().failed);
  readonly loadingMore = computed(() => this.state().loadingMore);
  readonly hasMore = computed(() => this.state().nextCursor !== null);
  readonly expanded = computed(() => this.state().expanded);
  /** Nothing matches (or nothing is highlighted yet). */
  readonly empty = computed(
    () =>
      this.loaded() &&
      !this.failed() &&
      (this.sort() === HIGHLIGHT_SORT.Article ? this.groups() : this.items()).length === 0,
  );

  /** Shows the list of a sort and search, from its first page. */
  async show(sort: HighlightSort, q: string): Promise<void> {
    this.generation += 1;
    const mine = this.generation;
    this.state.set({ ...INITIAL, sort, q });
    try {
      if (sort === HIGHLIGHT_SORT.Article) {
        const page = await firstValueFrom(this.api.articles(this.query(q)));
        if (mine === this.generation) {
          this.patch({ groups: page.groups, nextCursor: page.nextCursor, loaded: true });
        }
      } else {
        const page = await firstValueFrom(this.api.list(this.query(q)));
        if (mine === this.generation) {
          this.patch({ items: page.items, nextCursor: page.nextCursor, loaded: true });
        }
      }
    } catch {
      if (mine === this.generation) {
        this.patch({ loaded: true, failed: true });
      }
    }
  }

  /** The next page, appended. A failure keeps what is shown and leaves "Load more" in place. */
  async more(): Promise<void> {
    const { sort, q, nextCursor, loadingMore } = this.state();
    if (nextCursor === null || loadingMore) {
      return;
    }
    const mine = this.generation;
    this.patch({ loadingMore: true });
    try {
      if (sort === HIGHLIGHT_SORT.Article) {
        const page = await firstValueFrom(this.api.articles(this.query(q, nextCursor)));
        if (mine === this.generation) {
          this.patch({
            groups: [...this.groups(), ...page.groups],
            nextCursor: page.nextCursor,
            loadingMore: false,
          });
        }
      } else {
        const page = await firstValueFrom(this.api.list(this.query(q, nextCursor)));
        if (mine === this.generation) {
          this.patch({
            items: [...this.items(), ...page.items],
            nextCursor: page.nextCursor,
            loadingMore: false,
          });
        }
      }
    } catch (error) {
      if (mine === this.generation) {
        this.patch({ loadingMore: false });
        // A cursor the API no longer accepts (400): restart the list from its first page.
        if (error instanceof HttpErrorResponse && error.status === HttpStatusCode.BadRequest) {
          await this.show(sort, q);
        }
      }
    }
  }

  /** "+N more": all matching highlights of one article, in reading order. */
  async expand(linkId: string): Promise<void> {
    const mine = this.generation;
    const words = highlightWords(this.q());
    try {
      const { items } = await firstValueFrom(this.linkApi.list(linkId));
      if (mine === this.generation) {
        const matching = items.filter((item) => matchesWords(item.text, item.note, words));
        this.patch({ expanded: { ...this.expanded(), [linkId]: matching } });
      }
    } catch {
      // The two shown stay; "+N more" is still there to try again.
    }
  }

  private query(q: string, cursor?: string): HighlightListQuery {
    return {
      ...(q === '' ? {} : { q }),
      limit: HIGHLIGHTS_PAGE_LIMIT,
      ...(cursor === undefined ? {} : { cursor }),
    };
  }

  private patch(change: Partial<HighlightsPageState>): void {
    this.state.update((state) => ({ ...state, ...change }));
  }
}
