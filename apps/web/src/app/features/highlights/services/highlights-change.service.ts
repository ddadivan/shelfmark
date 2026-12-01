import { Service, signal } from '@angular/core';
import type { HighlightsChangeEvent } from '../models/highlights-change-event.interface';

/**
 * Ticks whenever the person's highlights change (made or removed in the Reader), so what shows
 * counts of them elsewhere reads them again: the sidebar row re-reads the summary on `serial`,
 * and `LinksStore` puts the link's new summary (`last`) on its card. No dependencies: the
 * Reader's store can bump it in any spec. Root.
 */
@Service()
export class HighlightsChange {
  private readonly count = signal(0);
  private readonly latest = signal<HighlightsChangeEvent | null>(null);

  /** Changes so far; read it to react to the next one. */
  readonly serial = this.count.asReadonly();
  /** The last change that knew its link's new summary (a fresh object each time). */
  readonly last = this.latest.asReadonly();

  /** `event` is the link's new summary when the caller knows it. */
  changed(event?: HighlightsChangeEvent): void {
    if (event) {
      this.latest.set({ ...event });
    }
    this.count.update((value) => value + 1);
  }
}
