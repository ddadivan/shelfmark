import {
  AI_ENDPOINT,
  READER_ARTICLE_VERSION,
  READER_BLOCK_KIND,
  type ArticleAskEvent,
  type AskErrorEvent,
  type AskDoneEvent,
  type AuthUser,
} from '@shelfmark/contracts';
import type { Response } from 'superagent';
import { AwaitableDeferrer } from '../../../test-utils/awaitable-deferrer';
import { createAuthTestApp } from '../../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../../test-utils/isolation/create-isolation-users';
import { asUser } from '../../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../../test-utils/reset-rate-limits';
import { seedLink } from '../../../test-utils/seed-link';
import { AskUsageService } from '../../ai/ask/ask-usage.service';
import { AiBackgroundService } from '../../ai/background/ai-background.service';
import type { ArticleAskChunk } from '../../ai/models/article-ask-chunk.type';
import { AI_ENV } from '../../ai/models/ai-env.const';
import type { ArticleAskSink } from '../../ai/models/article-ask-sink.interface';
import { MockAiProvider } from '../../ai/providers/mock-ai.provider';
import { AiSettingsService } from '../../ai/settings/ai-settings.service';
import { newBlock } from '../extract/new-block';
import { ArticleAskService } from './article-ask.service';
import type { ArticleAskDeadlines } from './models/article-ask-deadlines.interface';
import { ARTICLE_ASK_DEADLINES } from './models/article-ask-deadlines.token';

const TEXT = 'Good bread needs time.';

/** A sink like the SSE writer: ignores sends once closed, tells listeners when the client leaves. */
class FakeSink implements ArticleAskSink {
  readonly events: ArticleAskEvent[] = [];
  closed = false;
  private readonly listeners: (() => void)[] = [];

  send(event: ArticleAskEvent): void {
    if (!this.closed) this.events.push(event);
  }

  onAbort(listener: () => void): void {
    this.listeners.push(listener);
  }

  close(): void {
    this.closed = true;
    for (const listener of this.listeners.splice(0)) listener();
  }

  types(): string[] {
    return this.events.map((event) => event.type);
  }
}

const aborted = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) resolve();
    else signal.addEventListener('abort', () => resolve(), { once: true });
  });

function sse(res: Response, callback: (error: Error | null, body: unknown) => void): void {
  let text = '';
  res.setEncoding('utf8');
  res.on('data', (chunk: string) => {
    text += chunk;
  });
  res.on('end', () => callback(null, { text }));
}

describe('Ask about this article: stream lifecycle (ADR 0063)', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;
  const deferrer = new AwaitableDeferrer();
  const DEFAULTS: ArticleAskDeadlines = { streamMaxMs: 24000, firstOutputMs: 8000 };
  const deadlines: ArticleAskDeadlines = { ...DEFAULTS };

  beforeAll(async () => {
    t = await createAuthTestApp({
      env: { [AI_ENV.FullAccessEmails]: undefined },
      overrides: [
        { provide: AiBackgroundService, useValue: deferrer },
        { provide: ARTICLE_ASK_DEADLINES, useValue: deadlines },
      ],
    });
  });
  beforeEach(async () => {
    resetRateLimits(t.app);
    Object.assign(deadlines, DEFAULTS);
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
  });
  afterEach(async () => {
    deferrer.clear();
    vi.restoreAllMocks();
    await t.db.truncateAll();
  });
  afterAll(async () => {
    await t.close();
  });

  const owner = (): string => users.owner.userId;
  const user = (): AuthUser => ({ id: owner(), isDemo: false }) as AuthUser;
  const usage = async (): Promise<number> =>
    (await t.db.prisma.aiAskUsage.findMany({ where: { userId: owner() } })).reduce(
      (sum, row) => sum + row.questions,
      0,
    );

  async function linkWithCopy(): Promise<string> {
    const id = await seedLink(t.db.prisma, owner(), { title: 'Bread' });
    const article = {
      version: READER_ARTICLE_VERSION,
      title: 'Bread',
      author: null,
      publishedAt: null,
      minutes: 1,
      blocks: [
        newBlock(READER_BLOCK_KIND.Paragraph, {
          text: TEXT,
          spans: [{ text: TEXT, href: null, code: false, emphasis: false, strong: false }],
        }),
      ],
    };
    await t.db.prisma.linkReaderArticle.create({
      data: {
        linkId: id,
        userId: owner(),
        article: JSON.parse(JSON.stringify(article)),
        extractedAt: new Date(),
      },
    });
    return id;
  }
  const setup = async () => {
    await a
      .patch(AI_ENDPOINT.Settings)
      .send({ enabled: true, summaries: false, folderMode: 'off', tagsMode: 'off' })
      .expect(200);
    await deferrer.flush();
    const id = await linkWithCopy();
    const service = t.app.get(ArticleAskService);
    const plan = await service.open(owner(), id, { question: 'How long?', history: [] });
    return { id, service, plan };
  };
  /** Replaces the provider with `script`; resolves `started` when the call begins. */
  const provider = (
    script: (signal: AbortSignal, sink: FakeSink) => AsyncGenerator<ArticleAskChunk>,
    sink: FakeSink,
  ) => {
    const seen: { signal: AbortSignal | null } = { signal: null };
    let begin: () => void = () => undefined;
    const started = new Promise<void>((resolve) => {
      begin = resolve;
    });
    vi.spyOn(MockAiProvider.prototype, 'askArticle').mockImplementation(function (_input, signal) {
      seen.signal = signal;
      begin();
      return script(signal, sink);
    });
    return { seen, started };
  };
  const waitFor = async (check: () => boolean): Promise<void> => {
    for (let i = 0; i < 400 && !check(); i += 1) await new Promise((r) => setTimeout(r, 5));
    expect(check()).toBe(true);
  };

  it('counts a question whose client left before the first text, and aborts the provider', async () => {
    const { service, plan } = await setup();
    const sink = new FakeSink();
    const { seen, started } = provider(async function* (signal) {
      await aborted(signal);
      yield { type: 'error', retryable: true };
    }, sink);
    const run = service.ask(user(), plan, sink);
    await started;
    sink.close();
    await run;
    expect(seen.signal?.aborted).toBe(true);
    expect(sink.types()).toEqual(['meta']);
    expect(await usage()).toBe(1);
  });

  it('counts a question whose client left after partial text', async () => {
    const { service, plan } = await setup();
    const sink = new FakeSink();
    provider(async function* (signal) {
      yield { type: 'text', text: 'Partly ' };
      await aborted(signal);
      yield { type: 'error', retryable: true };
    }, sink);
    const run = service.ask(user(), plan, sink);
    await waitFor(() => sink.types().includes('text'));
    sink.close();
    await run;
    expect(sink.types()).toEqual(['meta', 'text']);
    expect(await usage()).toBe(1);
  });

  it('counts and truncates when the provider errors or throws after partial text', async () => {
    const { service, plan } = await setup();
    for (const how of ['error', 'throw'] as const) {
      const sink = new FakeSink();
      vi.restoreAllMocks();
      vi.spyOn(MockAiProvider.prototype, 'askArticle').mockImplementation(async function* () {
        yield { type: 'text', text: 'Partly [¶1] ' };
        if (how === 'throw') throw new Error('stream broke');
        yield { type: 'error', retryable: true };
      });
      await t.db.prisma.aiAskUsage.deleteMany();
      await service.ask(user(), plan, sink);
      expect(sink.types()).toEqual(['meta', 'text', 'cite', 'text', 'done']);
      expect((sink.events.at(-1) as AskDoneEvent).truncated).toBe(true);
      expect(await usage()).toBe(1);
    }
  });

  it('refunds when the provider throws before any text', async () => {
    const { service, plan } = await setup();
    const sink = new FakeSink();
    vi.spyOn(MockAiProvider.prototype, 'askArticle').mockImplementation(
      () =>
        ({
          [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error('boom')) }),
        }) as unknown as AsyncGenerator<ArticleAskChunk>,
    );
    await service.ask(user(), plan, sink);
    expect(sink.events.at(-1)).toMatchObject({
      type: 'error',
      reason: 'unavailable',
      counted: false,
    });
    expect(await usage()).toBe(0);
  });

  it('aborts at the first-output deadline and refunds', async () => {
    deadlines.firstOutputMs = 40;
    const { service, plan } = await setup();
    const sink = new FakeSink();
    const { seen } = provider(async function* (signal) {
      await aborted(signal);
      yield { type: 'error', retryable: true };
    }, sink);
    await service.ask(user(), plan, sink);
    expect(seen.signal?.aborted).toBe(true);
    expect(sink.types()).toEqual(['meta', 'error']);
    expect(sink.events.at(-1)).toMatchObject({ reason: 'unavailable', counted: false });
    expect(await usage()).toBe(0);
  });

  describe('a failure after the stream started ends it with an error event', () => {
    const post = async (id: string) => {
      const res = await a
        .post(`/api/links/${id}/ask`)
        .send({ question: 'How long?', history: [] })
        .buffer(true)
        .parse(sse);
      const text = (res.body as { text: string }).text;
      return {
        status: res.status,
        contentType: String(res.headers['content-type']),
        events: text
          .split('\n\n')
          .filter((frame) => frame.startsWith('data: '))
          .map((frame) => JSON.parse(frame.slice(6)) as ArticleAskEvent),
      };
    };

    it.each([
      ['entitlements', () => vi.spyOn(AiSettingsService.prototype, 'entitlements')],
      ['settings.read', () => vi.spyOn(AiSettingsService.prototype, 'read')],
      ['usage.takeLease', () => vi.spyOn(AskUsageService.prototype, 'takeLease')],
      ['usage.reserve', () => vi.spyOn(AskUsageService.prototype, 'reserve')],
    ] as const)('when %s throws', async (_name, spy) => {
      const { id } = await setup();
      spy().mockRejectedValueOnce(new Error('db down'));
      const res = await post(id);
      expect(res.status).toBe(200);
      expect(res.contentType).toContain('text/event-stream');
      expect(res.events.at(-1)).toMatchObject({
        type: 'error',
        reason: 'unavailable',
        counted: false,
      });
      expect(await usage()).toBe(0);
    });

    it('when allowance fails in a fail path, and when releasing the lease fails', async () => {
      const { id } = await setup();
      await t.db.prisma.aiSettings.update({
        where: { userId: owner() },
        data: { askLeaseUntil: new Date(Date.now() + 20_000) },
      });
      vi.spyOn(AskUsageService.prototype, 'allowance').mockRejectedValue(new Error('db down'));
      const busy = await post(id);
      expect(busy.events).toEqual([
        { type: 'error', reason: 'busy', counted: false, allowance: null },
      ]);
      vi.restoreAllMocks();
      await t.db.prisma.aiSettings.update({
        where: { userId: owner() },
        data: { askLeaseUntil: null },
      });
      vi.spyOn(AskUsageService.prototype, 'releaseLease').mockRejectedValue(new Error('db down'));
      const done = await post(id);
      expect(done.events.at(-1)?.type).toBe('done');
      expect(await usage()).toBe(1);
    });
  });

  it('answers the second of two simultaneous questions busy and counts exactly one', async () => {
    const { id } = await setup();
    const post = () =>
      a
        .post(`/api/links/${id}/ask`)
        .send({ question: 'How long?', history: [] })
        .buffer(true)
        .parse(sse);
    const [first, second] = await Promise.all([post(), post()]);
    const kinds = [first, second].map((res) => {
      const text = (res.body as { text: string }).text;
      const events = text
        .split('\n\n')
        .filter((frame) => frame.startsWith('data: '))
        .map((frame) => JSON.parse(frame.slice(6)) as ArticleAskEvent);
      return events.at(-1) as AskDoneEvent | AskErrorEvent;
    });
    expect(
      kinds.map((event) => (event.type === 'error' ? event.reason : event.type)).sort(),
    ).toEqual(['busy', 'done']);
    expect(await usage()).toBe(1);
  });
});
