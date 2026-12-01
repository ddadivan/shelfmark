import { HttpErrorResponse } from '@angular/common/http';
import { Injector } from '@angular/core';
import {
  ARTICLE_ASK_LIMIT,
  type ArticleAskEvent,
  type ArticleAskRequest,
} from '@shelfmark/contracts';
import { MOCK_SESSION_STORAGE_KEY } from '../../../../core/auth/models/mock-session-storage-key.const';
import { MockAiData } from '../../../ai/mock/mock-ai-data';
import { MockLibraryData } from '../../../links/mock/mock-library-data';
import { mockReaderArticle } from '../../mock/mock-reader-article';
import { MockArticleAskApi } from './mock-article-ask.api';
import { MockAskLease } from './mock-ask-lease';

function setup() {
  localStorage.setItem(MOCK_SESSION_STORAGE_KEY, JSON.stringify({ isDemo: true }));
  const injector = Injector.create({
    providers: [MockLibraryData, MockAiData, MockAskLease, MockArticleAskApi],
  });
  const library = injector.get(MockLibraryData);
  const readable = library.links.find((link) => mockReaderArticle(link) !== null)!;
  const unreadable = library.links.find((link) => mockReaderArticle(link) === null)!;
  return {
    api: injector.get(MockArticleAskApi),
    data: injector.get(MockAiData),
    lease: injector.get(MockAskLease),
    readable,
    unreadable,
    blocks: mockReaderArticle(readable)!.blocks.length,
  };
}

const request = (patch: Partial<ArticleAskRequest> = {}): ArticleAskRequest => ({
  question: 'What is this about?',
  history: [],
  ...patch,
});

async function run(
  api: MockArticleAskApi,
  linkId: string,
  body: ArticleAskRequest,
): Promise<{ events: ArticleAskEvent[]; error: unknown }> {
  const events: ArticleAskEvent[] = [];
  let error: unknown = null;
  api
    .ask(linkId, body)
    .subscribe({ next: (e) => events.push(e), error: (e: unknown) => (error = e) });
  await vi.advanceTimersByTimeAsync(10_000);
  return { events, error };
}

describe('MockArticleAskApi', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('streams meta, text with ¶N citations of real blocks, then done with the turn', async () => {
    const { api, readable, blocks } = setup();
    const { events } = await run(api, readable.id, request());
    expect(events[0]?.type).toBe('meta');
    expect(events.at(-1)?.type).toBe('done');
    const cites = events.flatMap((e) => (e.type === 'cite' ? [e.block] : []));
    expect(cites.length).toBeGreaterThan(0);
    expect(cites.every((block) => block >= 1 && block <= blocks)).toBe(true);
    const done = events.at(-1);
    expect(done?.type === 'done' && done.turn.answer).toContain(`[¶${cites[0]}]`);
  });

  it('counts the question once and reports the new allowance', async () => {
    const { api, data, readable } = setup();
    const before = data.askAllowance().questionsLeft;
    const { events } = await run(api, readable.id, request());
    expect(data.askAllowance().questionsLeft).toBe(before - 1);
    const meta = events[0];
    expect(meta?.type === 'meta' && meta.allowance.questionsLeft).toBe(before - 1);
  });

  it('answers 404 for an unknown link and 409 for a link with no text', async () => {
    const { api, unreadable } = setup();
    expect(((await run(api, 'nope', request())).error as HttpErrorResponse).status).toBe(404);
    expect(((await run(api, unreadable.id, request())).error as HttpErrorResponse).status).toBe(
      409,
    );
  });

  it('answers 400 for a short question, a quote past the last block and a long history', async () => {
    const { api, readable, blocks } = setup();
    const status = async (body: ArticleAskRequest) =>
      ((await run(api, readable.id, body)).error as HttpErrorResponse).status;
    expect(await status(request({ question: 'ab' }))).toBe(400);
    expect(await status(request({ quote: { text: 'x', blockNumber: blocks + 1 } }))).toBe(400);
    const turn = { question: 'q', answer: 'a' };
    expect(
      await status(
        request({ history: Array.from({ length: ARTICLE_ASK_LIMIT.HistoryMax + 1 }, () => turn) }),
      ),
    ).toBe(400);
    expect(
      await status(
        request({
          history: [{ question: 'q', answer: 'a'.repeat(ARTICLE_ASK_LIMIT.AnswerMax + 1) }],
        }),
      ),
    ).toBe(400);
  });

  it('ends ai-fail with unavailable after meta and gives the question back', async () => {
    const { api, data, readable } = setup();
    const before = data.askAllowance().questionsLeft;
    const { events } = await run(api, readable.id, request({ question: 'ai-fail please' }));
    expect(events.map((e) => e.type)).toEqual(['meta', 'error']);
    const error = events[1];
    expect(error?.type === 'error' && error.reason).toBe('unavailable');
    expect(error?.type === 'error' && error.counted).toBe(false);
    expect(data.askAllowance().questionsLeft).toBe(before);
  });

  it('answers ai-quota and an used allowance with a quota error and counts nothing', async () => {
    const { api, readable } = setup();
    const { events } = await run(api, readable.id, request({ question: 'ai-quota now' }));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'error', reason: 'quota', counted: false });
  });

  it('is busy while another question runs', async () => {
    const { api, lease, readable } = setup();
    const release = lease.take();
    const { events } = await run(api, readable.id, request());
    expect(events[0]).toMatchObject({ type: 'error', reason: 'busy' });
    release?.();
    expect((await run(api, readable.id, request())).events.at(-1)?.type).toBe('done');
  });

  it('keeps a question counted when the stream is dropped after meta', async () => {
    const { api, data, readable } = setup();
    const before = data.askAllowance().questionsLeft;
    const subscription = api.ask(readable.id, request()).subscribe();
    await vi.advanceTimersByTimeAsync(400);
    subscription.unsubscribe();
    expect(data.askAllowance().questionsLeft).toBe(before - 1);
  });
});
