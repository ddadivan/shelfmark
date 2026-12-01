import { HttpErrorResponse } from '@angular/common/http';
import { Injector } from '@angular/core';
import type { PutLinkDigestRequest } from '@shelfmark/contracts';
import { firstValueFrom, type Observable } from 'rxjs';
import { MOCK_SESSION_STORAGE_KEY } from '../../../../core/auth/models/mock-session-storage-key.const';
import { MockAiData } from '../../../ai/mock/mock-ai-data';
import { MockLibraryData } from '../../../links/mock/mock-library-data';
import { MockAskLease } from '../../ask/mock/mock-ask-lease';
import { MockHighlightsData } from '../../../highlights/mock/mock-highlights-data';
import { MockHighlightsApi } from '../../highlights/mock/mock-highlights.api';
import { mockReaderArticle } from '../../mock/mock-reader-article';
import { MockDigestApi } from './mock-digest.api';

function setup() {
  localStorage.setItem(MOCK_SESSION_STORAGE_KEY, JSON.stringify({ isDemo: true }));
  const injector = Injector.create({
    providers: [
      MockLibraryData,
      MockAiData,
      MockAskLease,
      MockHighlightsData,
      MockHighlightsApi,
      MockDigestApi,
    ],
  });
  const library = injector.get(MockLibraryData);
  return {
    api: injector.get(MockDigestApi),
    data: injector.get(MockAiData),
    lease: injector.get(MockAskLease),
    readable: library.links.find((link) => mockReaderArticle(link) !== null)!,
    unreadable: library.links.find((link) => mockReaderArticle(link) === null)!,
  };
}

async function run<T>(source: Observable<T>): Promise<T> {
  const result = firstValueFrom(source).then(
    (value) => ({ value, error: null as unknown }),
    (error: unknown) => ({ value: null as T | null, error }),
  );
  await vi.advanceTimersByTimeAsync(5_000);
  const settled = await result;
  if (settled.error) {
    throw settled.error;
  }
  return settled.value as T;
}

async function status(source: Observable<unknown>): Promise<number> {
  try {
    await run(source);
  } catch (error) {
    return (error as HttpErrorResponse).status;
  }
  return 0;
}

const put: PutLinkDigestRequest = {
  kind: 'key-points',
  goal: '',
  points: ['  One ', ' ', 'Two'],
  quoteIds: [],
  source: 'user',
};

describe('MockDigestApi', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('has no Digest at first, stores a trimmed one and removes it', async () => {
    const { api, readable } = setup();
    expect(await run(api.get(readable.id))).toBeNull();
    const saved = await run(api.put(readable.id, put));
    expect(saved.points).toEqual(['One', 'Two']);
    expect(await run(api.get(readable.id))).toMatchObject({ points: ['One', 'Two'] });
    await run(api.remove(readable.id));
    expect(await run(api.get(readable.id))).toBeNull();
  });

  it('refuses a Digest without a point, with too many points or a long one (400)', async () => {
    const { api, readable } = setup();
    expect(await status(api.put(readable.id, { ...put, points: [' '] }))).toBe(400);
    expect(
      await status(api.put(readable.id, { ...put, points: Array.from({ length: 13 }, () => 'x') })),
    ).toBe(400);
    expect(await status(api.put(readable.id, { ...put, points: ['x'.repeat(501)] }))).toBe(400);
  });

  it('keeps the goal only for the goal kind and drops quotes that are not highlights of the link', async () => {
    const { api, readable } = setup();
    expect((await run(api.put(readable.id, { ...put, goal: 'ignored' }))).goal).toBe('');
    const goal = await run(
      api.put(readable.id, { ...put, kind: 'goal', goal: '  decide  now ', quoteIds: ['nope'] }),
    );
    expect(goal).toMatchObject({ goal: 'decide now', quoteIds: [] });
  });

  it('answers 404 for an unknown link', async () => {
    const { api } = setup();
    expect(await status(api.get('nope'))).toBe(404);
  });

  it('drafts points without storing them and counts one question', async () => {
    const { api, data, readable } = setup();
    const before = data.askAllowance().questionsLeft;
    const response = await run(api.draft(readable.id, { kind: 'summary' }));
    expect(response.status).toBe('ready');
    expect(response.digest?.points.length).toBeGreaterThan(0);
    expect(response.digest?.source).toBe('ai');
    expect(data.askAllowance().questionsLeft).toBe(before - 1);
    expect(await run(api.get(readable.id))).toBeNull();
  });

  it('needs a goal for the goal kind (400), a saved text (409) and gives a failed draft back', async () => {
    const { api, data, readable, unreadable } = setup();
    expect(await status(api.draft(readable.id, { kind: 'goal' }))).toBe(400);
    expect(await status(api.draft(unreadable.id, { kind: 'summary' }))).toBe(409);
    const before = data.askAllowance().questionsLeft;
    const failed = await run(api.draft(readable.id, { kind: 'goal', goal: 'ai-fail' }));
    expect(failed).toEqual({ status: 'failed' });
    expect(data.askAllowance().questionsLeft).toBe(before);
  });

  it('answers quota for ai-quota and 409 while another question runs', async () => {
    const { api, lease, readable } = setup();
    expect(await run(api.draft(readable.id, { kind: 'goal', goal: 'ai-quota' }))).toEqual({
      status: 'quota',
    });
    const release = lease.take();
    expect(await status(api.draft(readable.id, { kind: 'summary' }))).toBe(409);
    release?.();
  });
});
