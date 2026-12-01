import { computed, effect, inject, Service, signal, untracked, type Signal } from '@angular/core';
import type { HighlightListItem } from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { HIGHLIGHTS_LIBRARY_API } from '../models/highlights-library-api.const';
import { HIGHLIGHTS_SEARCH_LIMIT } from '../models/highlights-search-limit.const';

/**
 * "In your highlights" of Search (Reader next, `Search` board): the highlights whose passage or
 * note has every word of the search (`GET /api/highlights?q=`), the newest few. Provided by the
 * group that shows them; `connect` hands it the search text (already settled by the feed's
 * debounce). A newer text drops the answer of an older one; a failure shows no group, search
 * still works. Nothing is asked for an empty text.
 */
@Service({ autoProvided: false })
export class HighlightsSearchService {
  private readonly api = inject(HIGHLIGHTS_LIBRARY_API);
  private readonly text = signal<Signal<string> | null>(null);
  private readonly state = signal<{
    query: string;
    items: readonly HighlightListItem[];
    more: boolean;
  }>({ query: '', items: [], more: false });
  private generation = 0;

  /** The highlights of the search that is on screen. */
  readonly items = computed(() =>
    this.state().query === (this.text()?.() ?? '') ? this.state().items : [],
  );
  /** More than shown match: the count reads "3+". */
  readonly more = computed(() => this.items().length > 0 && this.state().more);
  readonly query = computed(() => this.text()?.() ?? '');
  readonly loading = signal(false);

  constructor() {
    effect(() => {
      const query = this.query();
      untracked(() => void this.search(query));
    });
  }

  /** Binds the search text of the page (call once). */
  connect(text: Signal<string>): void {
    this.text.set(text);
  }

  private async search(query: string): Promise<void> {
    this.generation += 1;
    const mine = this.generation;
    if (query === '') {
      this.state.set({ query: '', items: [], more: false });
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    try {
      const response = await firstValueFrom(
        this.api.list({ q: query, limit: HIGHLIGHTS_SEARCH_LIMIT }),
      );
      if (mine === this.generation) {
        this.state.set({
          query,
          items: response.items,
          more: response.nextCursor !== null,
        });
      }
    } catch {
      if (mine === this.generation) {
        this.state.set({ query, items: [], more: false });
      }
    } finally {
      if (mine === this.generation) {
        this.loading.set(false);
      }
    }
  }
}
