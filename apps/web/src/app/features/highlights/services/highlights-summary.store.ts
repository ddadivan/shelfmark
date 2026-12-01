import { computed, effect, inject, Service, signal, untracked } from '@angular/core';
import type { HighlightSummaryResponse } from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { HIGHLIGHTS_LIBRARY_API } from '../models/highlights-library-api.const';
import { HighlightsChange } from './highlights-change.service';

/**
 * The counts of the sidebar row "Highlights" and the lead of the Highlights page
 * (`GET /api/highlights/summary`). Loaded once, then again after every change of the person's
 * highlights (`HighlightsChange`). A failure keeps the last counts and shows none at first: the
 * count is a nicety next to the row. Root.
 */
@Service()
export class HighlightsSummary {
  private readonly api = inject(HIGHLIGHTS_LIBRARY_API);
  private readonly change = inject(HighlightsChange);
  private readonly state = signal<HighlightSummaryResponse | null>(null);
  private requested = false;
  /** Bumped by every request: a late answer of an older one is dropped. */
  private generation = 0;

  readonly loaded = computed(() => this.state() !== null);
  readonly highlights = computed(() => this.state()?.highlights ?? 0);
  readonly articles = computed(() => this.state()?.articles ?? 0);

  constructor() {
    effect(() => {
      this.change.serial();
      untracked(() => {
        if (this.requested) {
          void this.refresh();
        }
      });
    });
  }

  /** The first read; later calls do nothing. */
  async load(): Promise<void> {
    if (!this.requested) {
      this.requested = true;
      await this.refresh();
    }
  }

  async refresh(): Promise<void> {
    this.generation += 1;
    const mine = this.generation;
    try {
      const summary = await firstValueFrom(this.api.summary());
      if (mine === this.generation) {
        this.state.set(summary);
      }
    } catch {
      // Keep what is shown.
    }
  }
}
