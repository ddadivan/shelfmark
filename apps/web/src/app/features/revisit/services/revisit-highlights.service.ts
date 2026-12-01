import { computed, inject, Service, signal } from '@angular/core';
import { HIGHLIGHT_LIMIT, type HighlightListItem } from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { HIGHLIGHTS_LIBRARY_API } from '../../highlights/models/highlights-library-api.const';

/**
 * "From your highlights" on Revisit (Reader next, `Revisit` board; page-scoped): three random
 * highlights at least a month old (`GET /api/highlights/revisit`). "Show others" asks again with
 * `exclude` = the ones already shown (the newest `RevisitExcludeMax` ids, the API's cap); when
 * nothing else is left the draw starts over. A failure leaves the group out: Revisit works
 * without it.
 */
@Service({ autoProvided: false })
export class RevisitHighlights {
  private readonly api = inject(HIGHLIGHTS_LIBRARY_API);
  private readonly state = signal<readonly HighlightListItem[]>([]);
  private readonly done = signal(false);
  private readonly busy = signal(false);
  /** Every id shown since the draw began. */
  private seen: string[] = [];

  readonly items = this.state.asReadonly();
  readonly loaded = this.done.asReadonly();
  readonly loading = this.busy.asReadonly();
  readonly shown = computed(() => this.state().length > 0);

  async load(): Promise<void> {
    await this.draw([]);
    this.done.set(true);
  }

  /** "Show others": three more, never the ones shown so far. */
  async others(): Promise<void> {
    if (this.busy()) {
      return;
    }
    const exclude = this.seen.slice(-HIGHLIGHT_LIMIT.RevisitExcludeMax);
    const found = await this.draw(exclude);
    if (!found && exclude.length > 0) {
      // All of them were shown: start over.
      this.seen = [];
      await this.draw([]);
    }
  }

  private async draw(exclude: readonly string[]): Promise<boolean> {
    this.busy.set(true);
    try {
      const { items } = await firstValueFrom(this.api.revisit(exclude));
      if (items.length > 0) {
        this.state.set(items);
        this.seen = [...this.seen, ...items.map((item) => item.id)];
      }
      return items.length > 0;
    } catch {
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
