import { Service, signal } from '@angular/core';

/**
 * Ticks whenever the person's highlights change (made or removed in the Reader), so what shows
 * counts of them elsewhere (the sidebar row) reads them again. No data, no dependencies: the
 * Reader's store can bump it in any spec. Root.
 */
@Service()
export class HighlightsChange {
  private readonly count = signal(0);

  /** Changes so far; read it to react to the next one. */
  readonly serial = this.count.asReadonly();

  changed(): void {
    this.count.update((value) => value + 1);
  }
}
