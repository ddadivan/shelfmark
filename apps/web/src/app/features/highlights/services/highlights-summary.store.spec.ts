import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { HIGHLIGHTS_LIBRARY_API } from '../models/highlights-library-api.const';
import type { HighlightsLibraryApi } from '../models/highlights-library-api.interface';
import { HighlightsChange } from './highlights-change.service';
import { HighlightsSummary } from './highlights-summary.store';

function setup(summary: HighlightsLibraryApi['summary']) {
  const api = { summary: vi.fn(summary) } as unknown as HighlightsLibraryApi;
  TestBed.configureTestingModule({
    providers: [{ provide: HIGHLIGHTS_LIBRARY_API, useValue: api }],
  });
  return {
    store: TestBed.inject(HighlightsSummary),
    change: TestBed.inject(HighlightsChange),
    api,
  };
}

describe('HighlightsSummary', () => {
  it('reads the counts once and keeps them', async () => {
    const { store, api } = setup(() => of({ highlights: 24, articles: 9 }));
    expect(store.loaded()).toBe(false);
    await store.load();
    await store.load();
    expect(api.summary).toHaveBeenCalledTimes(1);
    expect(store.highlights()).toBe(24);
    expect(store.articles()).toBe(9);
    expect(store.loaded()).toBe(true);
  });

  it('reads them again after a change of the highlights', async () => {
    let n = 0;
    const { store, change, api } = setup(() => of({ highlights: ++n, articles: 1 }));
    await store.load();
    change.changed();
    TestBed.tick();
    await Promise.resolve();
    await Promise.resolve();
    expect(api.summary).toHaveBeenCalledTimes(2);
    expect(store.highlights()).toBe(2);
  });

  it('does not read before the first load, even after a change', () => {
    const { change, api } = setup(() => of({ highlights: 1, articles: 1 }));
    TestBed.inject(HighlightsSummary);
    change.changed();
    TestBed.tick();
    expect(api.summary).not.toHaveBeenCalled();
  });

  it('shows no count when the read fails', async () => {
    const { store } = setup(() => throwError(() => new Error('down')));
    await store.load();
    expect(store.loaded()).toBe(false);
    expect(store.highlights()).toBe(0);
  });
});
