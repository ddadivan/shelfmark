import { HttpErrorResponse } from '@angular/common/http';
import { Injector } from '@angular/core';
import { HIGHLIGHT_LIMIT, type HighlightListItem } from '@shelfmark/contracts';
import { firstValueFrom, type Observable } from 'rxjs';
import { MockLibraryData } from '../../links/mock/mock-library-data';
import { MockHighlightsApi } from '../../reader/highlights/mock/mock-highlights.api';
import { MockHighlightsData } from './mock-highlights-data';
import { MockHighlightsLibraryApi } from './mock-highlights-library.api';

async function run<T>(source: Observable<T>): Promise<T> {
  const result = firstValueFrom(source);
  await vi.advanceTimersByTimeAsync(2_000);
  return result;
}

function setup() {
  const injector = Injector.create({
    providers: [MockLibraryData, MockHighlightsData, MockHighlightsApi, MockHighlightsLibraryApi],
  });
  return {
    api: injector.get(MockHighlightsLibraryApi),
    perLink: injector.get(MockHighlightsApi),
    library: injector.get(MockLibraryData),
    data: injector.get(MockHighlightsData),
  };
}

const DAY = 86_400_000;

describe('MockHighlightsLibraryApi', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('seeds several links with highlights and puts the summary on them', () => {
    const { library } = setup();
    const marked = library.links.filter((link) => link.highlights !== null);
    expect(marked.length).toBeGreaterThan(4);
    const first = marked.find((link) => (link.highlights?.count ?? 0) > 1);
    expect(first?.highlights?.first?.length).toBeGreaterThan(10);
  });

  it('summarises the counts of highlights and of the articles that have some', async () => {
    const { api, library } = setup();
    const summary = await run(api.summary());
    const marked = library.links.filter((link) => link.highlights !== null);
    expect(summary.articles).toBe(marked.length);
    expect(summary.highlights).toBe(
      marked.reduce((sum, link) => sum + (link.highlights?.count ?? 0), 0),
    );
  });

  it('lists the newest first, in pages with a cursor', async () => {
    const { api } = setup();
    const first = await run(api.list({ limit: 4 }));
    expect(first.items).toHaveLength(4);
    expect(first.nextCursor).not.toBeNull();
    const dates = first.items.map((item) => item.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
    const second = await run(api.list({ limit: 4, cursor: first.nextCursor ?? '' }));
    const ids = new Set(first.items.map((item) => item.id));
    expect(second.items.every((item) => !ids.has(item.id))).toBe(true);
  });

  it('searches the passage and the note, every word, in any case', async () => {
    const { api } = setup();
    const all = (await run(api.list({ limit: 50 }))).items;
    const noted = all.find((item) => item.note !== null);
    const word = noted?.note?.split(/\s+/)[0] ?? '';
    const hits = (await run(api.list({ q: word.toUpperCase(), limit: 50 }))).items;
    expect(hits.map((item) => item.id)).toContain(noted?.id);
    expect((await run(api.list({ q: 'zzzqqq', limit: 50 }))).items).toEqual([]);
  });

  it('groups by article, newest highlight first, with the first two and the whole count', async () => {
    const { api } = setup();
    const all = (await run(api.list({ limit: 50 }))).items;
    const page = await run(api.articles({ limit: 50 }));
    const newest = (id: string): string => all.find((item) => item.link.id === id)?.createdAt ?? '';
    const times = page.groups.map((group) => newest(group.link.id));
    expect(times).toEqual([...times].sort((a, b) => b.localeCompare(a)));
    expect(page.groups.every((group) => group.items.length <= 2)).toBe(true);
    expect(page.groups.some((group) => group.count > 2)).toBe(true);
    expect(page.total).toBe(page.groups.reduce((sum, group) => sum + group.count, 0));
    expect(page.articles).toBe(page.groups.length);
  });

  it('pages the groups with a cursor', async () => {
    const { api } = setup();
    const first = await run(api.articles({ limit: 2 }));
    expect(first.groups).toHaveLength(2);
    const second = await run(api.articles({ limit: 2, cursor: first.nextCursor ?? '' }));
    expect(second.groups[0]?.link.id).not.toBe(first.groups[0]?.link.id);
  });

  it('draws three random highlights older than a month, never an excluded one', async () => {
    const { api } = setup();
    const first = await run(api.revisit());
    expect(first.items).toHaveLength(HIGHLIGHT_LIMIT.RevisitCount);
    const limit = Date.now() - HIGHLIGHT_LIMIT.RevisitMinAgeDays * DAY;
    expect(first.items.every((item) => Date.parse(item.createdAt) <= limit)).toBe(true);
    expect(first.items.every((item) => item.anchored)).toBe(true);
    const others = await run(api.revisit(first.items.map((item) => item.id)));
    const ids = new Set(first.items.map((item) => item.id));
    expect(others.items.every((item: HighlightListItem) => !ids.has(item.id))).toBe(true);
  });

  it('refuses more exclude ids than the API takes', async () => {
    const { api } = setup();
    const exclude = Array.from(
      { length: HIGHLIGHT_LIMIT.RevisitExcludeMax + 1 },
      (_, n) => `x${n}`,
    );
    const settled = firstValueFrom(api.revisit(exclude)).then(
      () => null,
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(2_000);
    const error = await settled;
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).status).toBe(400);
  });

  it('follows a highlight made or removed through the per-link API', async () => {
    const { api, perLink, library, data } = setup();
    const link = library.links.find(
      (item) => data.canonical(item.id) !== null && item.highlights === null,
    );
    const text = link ? (data.canonical(link.id)?.text ?? '') : '';
    expect(text).not.toBe('');
    const id = link?.id ?? '';
    const summaryOf = () => library.links.find((item) => item.id === id)?.highlights;
    const created = await run(
      perLink.create(id, { startOffset: 10, endOffset: 30, text: text.slice(10, 30) }),
    );
    expect(summaryOf()?.count).toBe(1);
    expect((await run(api.summary())).articles).toBeGreaterThan(0);
    await run(perLink.remove(created.id));
    expect(summaryOf()).toBeNull();
  });
});
