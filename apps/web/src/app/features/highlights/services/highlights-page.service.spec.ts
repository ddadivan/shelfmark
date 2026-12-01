import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { Highlight, HighlightArticleGroup, HighlightListItem } from '@shelfmark/contracts';
import { of, throwError } from 'rxjs';
import { HIGHLIGHTS_API } from '../../reader/highlights/models/highlights-api.const';
import type { HighlightsApi } from '../../reader/highlights/models/highlights-api.interface';
import { HIGHLIGHTS_LIBRARY_API } from '../models/highlights-library-api.const';
import type { HighlightsLibraryApi } from '../models/highlights-library-api.interface';
import { HighlightsPage } from './highlights-page.service';

const GROUP = { link: { id: 'l1' }, count: 3, items: [] } as unknown as HighlightArticleGroup;
const ITEM = { id: 'h1' } as unknown as HighlightListItem;

function setup(library: Partial<HighlightsLibraryApi>, link: Partial<HighlightsApi> = {}) {
  const api = {
    articles: vi.fn(() => of({ groups: [GROUP], nextCursor: 'c', total: 3, articles: 1 })),
    list: vi.fn(() => of({ items: [ITEM], nextCursor: null })),
    ...library,
  } as unknown as HighlightsLibraryApi;
  TestBed.configureTestingModule({
    providers: [
      { provide: HIGHLIGHTS_LIBRARY_API, useValue: api },
      { provide: HIGHLIGHTS_API, useValue: link },
      HighlightsPage,
    ],
  });
  return { page: TestBed.inject(HighlightsPage), api };
}

describe('HighlightsPage', () => {
  it('shows the groups by article and pages on with more()', async () => {
    const { page, api } = setup({});
    await page.show('article', 'drift');
    expect(api.articles).toHaveBeenCalledWith({ q: 'drift', limit: 25 });
    expect(page.groups()).toEqual([GROUP]);
    expect(page.hasMore()).toBe(true);
    await page.more();
    expect(api.articles).toHaveBeenLastCalledWith({ q: 'drift', limit: 25, cursor: 'c' });
    expect(page.groups()).toHaveLength(2);
  });

  it('shows the newest first without a search word when there is none', async () => {
    const { page, api } = setup({});
    await page.show('newest', '');
    expect(api.list).toHaveBeenCalledWith({ limit: 25 });
    expect(page.items()).toEqual([ITEM]);
    expect(page.hasMore()).toBe(false);
    expect(page.empty()).toBe(false);
  });

  it('is empty when nothing matches, and failed when the request fails', async () => {
    const empty = setup({ list: () => of({ items: [], nextCursor: null }) });
    await empty.page.show('newest', 'zzz');
    expect(empty.page.empty()).toBe(true);
    TestBed.resetTestingModule();
    const failing = setup({ articles: () => throwError(() => new Error('down')) });
    await failing.page.show('article', '');
    expect(failing.page.failed()).toBe(true);
    expect(failing.page.empty()).toBe(false);
  });

  it('keeps what is shown when the next page fails', async () => {
    const { page, api } = setup({});
    await page.show('article', '');
    vi.mocked(api.articles).mockReturnValueOnce(throwError(() => new Error('down')));
    await page.more();
    expect(page.groups()).toEqual([GROUP]);
    expect(page.loadingMore()).toBe(false);
    expect(page.hasMore()).toBe(true);
  });

  it('restarts from the first page when the next cursor is refused with a 400', async () => {
    const { page, api } = setup({});
    await page.show('article', '');
    vi.mocked(api.articles).mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 400 })),
    );
    await page.more();
    expect(api.articles).toHaveBeenLastCalledWith({ limit: 25 });
    expect(page.groups()).toEqual([GROUP]);
    expect(page.failed()).toBe(false);
  });

  it('opens "+N more" with the highlights of the article that match the words', async () => {
    const rows = [
      { id: 'a', text: 'Drift is quiet', note: null },
      { id: 'b', text: 'Other', note: null },
    ] as unknown as Highlight[];
    const { page } = setup({}, { list: () => of({ items: rows }) });
    await page.show('article', 'drift');
    await page.expand('l1');
    expect(page.expanded()['l1']?.map((item) => item.id)).toEqual(['a']);
  });

  it('drops the answer of an older show', async () => {
    let release: (() => void) | undefined;
    const { page, api } = setup({});
    vi.mocked(api.list).mockReturnValueOnce(
      new (await import('rxjs')).Observable((subscriber) => {
        release = () => {
          subscriber.next({ items: [ITEM], nextCursor: null });
          subscriber.complete();
        };
      }),
    );
    const first = page.show('newest', 'a');
    await page.show('article', 'b');
    release?.();
    await first;
    expect(page.sort()).toBe('article');
    expect(page.items()).toEqual([]);
  });
});
