import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { HighlightListItem } from '@shelfmark/contracts';
import { Observable, of, Subject, throwError } from 'rxjs';
import { HIGHLIGHTS_LIBRARY_API } from '../models/highlights-library-api.const';
import type { HighlightsLibraryApi } from '../models/highlights-library-api.interface';
import { HighlightsSearchService } from './highlights-search.service';

const ITEM = { id: 'h1', text: 'Content drift' } as unknown as HighlightListItem;

function setup(list: HighlightsLibraryApi['list']) {
  const api = { list: vi.fn(list) } as unknown as HighlightsLibraryApi;
  TestBed.configureTestingModule({
    providers: [{ provide: HIGHLIGHTS_LIBRARY_API, useValue: api }, HighlightsSearchService],
  });
  const text = signal('');
  const service = TestBed.inject(HighlightsSearchService);
  service.connect(text);
  return { service, text, api };
}

async function settle(): Promise<void> {
  TestBed.tick();
  await Promise.resolve();
  await Promise.resolve();
  TestBed.tick();
}

describe('HighlightsSearchService', () => {
  it('asks nothing for an empty search', async () => {
    const { service, api } = setup(() => of({ items: [ITEM], nextCursor: null }));
    await settle();
    expect(api.list).not.toHaveBeenCalled();
    expect(service.items()).toEqual([]);
  });

  it('searches the highlights with the words and shows the newest few', async () => {
    const { service, text, api } = setup(() => of({ items: [ITEM], nextCursor: 'next' }));
    text.set('drift');
    await settle();
    expect(api.list).toHaveBeenCalledWith({ q: 'drift', limit: 3 });
    expect(service.items()).toEqual([ITEM]);
    expect(service.more()).toBe(true);
  });

  it('shows no stale group while the next search is on its way, and drops an old answer', async () => {
    const first = new Subject<{ items: HighlightListItem[]; nextCursor: null }>();
    let calls = 0;
    const { service, text } = setup(() =>
      ++calls === 1 ? first : of({ items: [], nextCursor: null }),
    );
    text.set('drift');
    await settle();
    text.set('other');
    await settle();
    first.next({ items: [ITEM], nextCursor: null });
    await settle();
    expect(service.items()).toEqual([]);
  });

  it('cancels the request in flight for a newer text and when the service is destroyed', async () => {
    let unsubscribed = 0;
    const { service, text } = setup(
      () =>
        new Observable(() => () => {
          unsubscribed += 1;
        }),
    );
    text.set('drift');
    await settle();
    expect(service.loading()).toBe(true);
    text.set('other');
    await settle();
    expect(unsubscribed).toBe(1);
    TestBed.resetTestingModule();
    expect(unsubscribed).toBe(2);
  });

  it('shows no group when the request fails', async () => {
    const { service, text } = setup(() => throwError(() => new Error('down')));
    text.set('drift');
    await settle();
    expect(service.items()).toEqual([]);
    expect(service.loading()).toBe(false);
  });
});
