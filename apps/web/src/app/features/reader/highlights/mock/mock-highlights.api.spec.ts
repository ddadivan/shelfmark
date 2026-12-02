import { HttpErrorResponse } from '@angular/common/http';
import { Injector } from '@angular/core';
import {
  HIGHLIGHT_ERROR_MESSAGE,
  HIGHLIGHT_LIMIT,
  readerArticleText,
  type CreateHighlightRequest,
} from '@shelfmark/contracts';
import { firstValueFrom, type Observable } from 'rxjs';
import { MockHighlightsData } from '../../../highlights/mock/mock-highlights-data';
import { MockLibraryData } from '../../../links/mock/mock-library-data';
import { mockReaderArticle } from '../../mock/mock-reader-article';
import { MockHighlightsApi } from './mock-highlights.api';

async function run<T>(source: Observable<T>): Promise<T> {
  const result = firstValueFrom(source);
  await vi.advanceTimersByTimeAsync(2_000);
  return result;
}

async function failure(source: Observable<unknown>): Promise<HttpErrorResponse> {
  // The handler is attached before the clock moves, so the rejection is never unhandled.
  const settled = firstValueFrom(source).then(
    () => null,
    (caught: unknown) => caught,
  );
  await vi.advanceTimersByTimeAsync(2_000);
  const error = await settled;
  expect(error).toBeInstanceOf(HttpErrorResponse);
  return error as HttpErrorResponse;
}

function setup() {
  const injector = Injector.create({
    providers: [MockLibraryData, MockHighlightsData, MockHighlightsApi],
  });
  const library = injector.get(MockLibraryData);
  const readable = library.links.filter((link) => mockReaderArticle(link) !== null);
  // The last readable link has no seeded highlights of the mock library.
  const link = readable.at(-1)!;
  const article = mockReaderArticle(link)!;
  const text = readerArticleText(article).text;
  const phrase = text.slice(10, 30);
  const request = (patch: Partial<CreateHighlightRequest> = {}): CreateHighlightRequest => ({
    startOffset: 10,
    endOffset: 30,
    text: phrase,
    ...patch,
  });
  return { api: injector.get(MockHighlightsApi), library, readable, link, text, phrase, request };
}

describe('MockHighlightsApi', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('creates, lists in reading order, edits the note and removes', async () => {
    const { api, link, text, request } = setup();
    const later = await run(
      api.create(link.id, request({ startOffset: 40, endOffset: 60, text: text.slice(40, 60) })),
    );
    const first = await run(api.create(link.id, request({ note: '  Mine  ' })));
    expect(first).toMatchObject({ linkId: link.id, note: 'Mine', anchored: true, origin: 'own' });
    expect(first.blockNumber).toBeGreaterThan(0);

    const listed = await run(api.list(link.id));
    expect(listed.items.map((item) => item.id)).toEqual([first.id, later.id]);

    const edited = await run(api.update(first.id, { note: '   ' }));
    expect(edited.note).toBeNull();
    await run(api.remove(first.id));
    expect((await run(api.list(link.id))).items.map((item) => item.id)).toEqual([later.id]);
  });

  it('refuses what the API refuses', async () => {
    const { api, link, request, phrase } = setup();
    expect((await failure(api.create(link.id, request({ text: '' })))).status).toBe(400);
    expect(
      (
        await failure(
          api.create(link.id, request({ note: 'x'.repeat(HIGHLIGHT_LIMIT.NoteMax + 1) })),
        )
      ).status,
    ).toBe(400);
    expect((await failure(api.create(link.id, request({ note: 'bell\u0007' })))).status).toBe(400);
    expect((await failure(api.create(link.id, request({ endOffset: 10 })))).status).toBe(400);
    expect((await failure(api.create('nope', request()))).status).toBe(404);

    const stale = await failure(api.create(link.id, request({ text: `${phrase}x` })));
    expect(stale.status).toBe(409);
    expect(stale.error.message).toBe(HIGHLIGHT_ERROR_MESSAGE.Stale);

    await run(api.create(link.id, request()));
    const overlap = await failure(
      api.create(link.id, request({ startOffset: 20, endOffset: 30, text: phrase.slice(10) })),
    );
    expect(overlap.error.message).toBe(HIGHLIGHT_ERROR_MESSAGE.Overlap);
  });

  it('answers NoCopy for a page without article text', async () => {
    const { api, library } = setup();
    const video = library.links.find((link) => mockReaderArticle(link) === null)!;
    const error = await failure(
      api.create(video.id, { startOffset: 0, endOffset: 3, text: 'abc' }),
    );
    expect(error.error.message).toBe(HIGHLIGHT_ERROR_MESSAGE.NoCopy);
  });

  it('starts every readable link with anchored highlights and one orphan on the second, last in the list', async () => {
    const { api, readable } = setup();
    const first = (await run(api.list(readable[0]!.id))).items;
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((item) => item.anchored)).toBe(true);
    const text = readerArticleText(mockReaderArticle(readable[0]!)!).text;
    for (const item of first) {
      expect(text.slice(item.startOffset, item.endOffset)).toBe(item.text);
    }

    const second = (await run(api.list(readable[1]!.id))).items;
    const orphans = second.filter((item) => !item.anchored);
    expect(orphans).toHaveLength(1);
    expect(second.at(-1)).toBe(orphans[0]);
    expect(orphans[0]?.blockNumber).toBeNull();
    expect(orphans[0]?.note).toBe('This passage was in an earlier copy of the page.');

    let orphanCount = 0;
    for (const link of readable) {
      const items = (await run(api.list(link.id))).items;
      orphanCount += items.filter((item) => !item.anchored).length;
    }
    expect(orphanCount).toBe(1);
  });

  it('does not edit a highlight it does not know', async () => {
    const { api } = setup();
    expect((await failure(api.update('missing', { note: 'x' }))).status).toBe(404);
    expect((await failure(api.remove('missing'))).status).toBe(404);
  });
});
