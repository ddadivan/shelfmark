import {
  AI_ENDPOINT,
  DIGEST_DRAFT_STATUS,
  DIGEST_LIMIT,
  READER_ARTICLE_VERSION,
  READER_BLOCK_KIND,
  type ApiError,
  type DraftDigestRequest,
  type DraftDigestResponse,
  type LinkDigest,
  type PutLinkDigestRequest,
  type ReaderArticle,
} from '@shelfmark/contracts';
import { Logger } from '@nestjs/common';
import { AwaitableDeferrer } from '../../../test-utils/awaitable-deferrer';
import { createAuthTestApp } from '../../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../../test-utils/isolation/create-isolation-users';
import { expectIsolated } from '../../../test-utils/isolation/expect-isolated';
import { randomUuidV7 } from '../../../test-utils/isolation/random-uuid-v7';
import { anonymous, asUser } from '../../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../../test-utils/reset-rate-limits';
import { seedLink } from '../../../test-utils/seed-link';
import { AiBackgroundService } from '../../ai/background/ai-background.service';
import { AI_ENV } from '../../ai/models/ai-env.const';
import { MockAiProvider } from '../../ai/providers/mock-ai.provider';
import { DIGEST_DRAFT_LIMIT } from './models/digest-draft-limit.const';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { SafeFetcherService } from '../../fetcher/safe-fetcher.service';
import { newBlock } from '../extract/new-block';

const P1 = 'Good bread needs time more than it needs skill.';
const P2 = 'Start with a simple dough: flour, water, salt and a little yeast.';

function paragraph(text: string) {
  return newBlock(READER_BLOCK_KIND.Paragraph, {
    text,
    spans: [{ text, href: null, code: false, emphasis: false, strong: false }],
  });
}

const COPY: ReaderArticle = {
  version: READER_ARTICLE_VERSION,
  title: 'Bread',
  author: null,
  publishedAt: null,
  minutes: 1,
  blocks: [paragraph(P1), paragraph(P2)],
};

const digestUrl = (id: string): string => `/api/links/${id}/digest`;
const draftUrl = (id: string): string => `/api/links/${id}/digest/draft`;

describe('Digest of a link (ADR 0063 section 3)', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;
  let b: TestAgent;
  const deferrer = new AwaitableDeferrer();

  beforeAll(async () => {
    t = await createAuthTestApp({
      env: { [AI_ENV.FullAccessEmails]: undefined },
      overrides: [{ provide: AiBackgroundService, useValue: deferrer }],
    });
  });

  beforeEach(async () => {
    resetRateLimits(t.app);
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
    b = asUser(t.app, users.intruder);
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
  async function linkOf(userId = owner(), withCopy = true): Promise<string> {
    const id = await seedLink(t.db.prisma, userId, { title: 'Bread' });
    if (withCopy) {
      await t.db.prisma.linkReaderArticle.create({
        data: {
          linkId: id,
          userId,
          article: JSON.parse(JSON.stringify(COPY)),
          extractedAt: new Date(),
        },
      });
    }
    return id;
  }
  async function highlightOf(linkId: string, userId = owner(), start = 0): Promise<string> {
    const row = await t.db.prisma.highlight.create({
      data: {
        userId,
        linkId,
        text: P1.slice(start, start + 4),
        startOffset: start,
        endOffset: start + 4,
        textHash: 'a'.repeat(64),
      },
    });
    return row.id;
  }
  const turnOn = async (agent: TestAgent = a, extra: Record<string, unknown> = {}) => {
    await agent
      .patch(AI_ENDPOINT.Settings)
      .send({ enabled: true, summaries: false, folderMode: 'off', tagsMode: 'off', ...extra })
      .expect(200);
    await deferrer.flush();
  };
  const put = (id: string, extra: Partial<PutLinkDigestRequest> = {}): PutLinkDigestRequest => ({
    kind: 'key-points',
    goal: '',
    points: ['Time matters.', 'Use the fridge.'],
    quoteIds: [],
    source: 'user',
    ...extra,
  });
  const store = async (
    id: string,
    extra: Partial<PutLinkDigestRequest> = {},
    agent: TestAgent = a,
  ): Promise<LinkDigest> =>
    (await agent.put(digestUrl(id)).send(put(id, extra)).expect(200)).body as LinkDigest;
  const usage = async (): Promise<number> =>
    (await t.db.prisma.aiAskUsage.findMany({ where: { userId: owner() } })).reduce(
      (sum, row) => sum + row.questions,
      0,
    );

  describe('data isolation', () => {
    it('is the same 404 for a foreign link as for a missing one, on every route', async () => {
      let linkId = '';
      await expectIsolated(t.app, users, {
        create: async (agent) => {
          linkId = await linkOf();
          await agent.put(digestUrl(linkId)).send(put(linkId)).expect(200);
          return linkId;
        },
        read: (agent, id) => agent.get(digestUrl(id)),
        update: (agent, id) => agent.put(digestUrl(id)).send(put(id, { points: ['stolen'] })),
        remove: (agent, id) => agent.delete(digestUrl(id)),
        skip: {
          list: 'a digest is reached through its link only; there is no list route',
          reference: 'quote ids are checked in their own test (foreign highlights are dropped)',
        },
      });
      const row = await t.db.prisma.linkDigest.findFirst({ where: { linkId } });
      expect(row?.points).toEqual(['Time matters.', 'Use the fridge.']);
    });

    it('answers 404 to the intruder on the draft route without a model call or a count', async () => {
      const id = await linkOf();
      await turnOn(b);
      const draft = vi.spyOn(MockAiProvider.prototype, 'draftDigest');
      const foreign = await b.post(draftUrl(id)).send({ kind: 'summary' });
      const missing = await b.post(draftUrl(randomUuidV7())).send({ kind: 'summary' });
      expect(foreign.status).toBe(404);
      expect((foreign.body as ApiError).message).toBe((missing.body as ApiError).message);
      expect(draft).not.toHaveBeenCalled();
      expect(await t.db.prisma.aiAskUsage.count()).toBe(0);
    });

    it('is 401 without a session and 404 for a trashed link', async () => {
      const id = await linkOf();
      for (const request of [
        anonymous(t.app).get(digestUrl(id)),
        anonymous(t.app).put(digestUrl(id)).send(put(id)),
        anonymous(t.app).delete(digestUrl(id)),
        anonymous(t.app).post(draftUrl(id)).send({ kind: 'summary' }),
      ]) {
        expect((await request).status).toBe(401);
      }
      await t.db.prisma.link.update({ where: { id }, data: { deletedAt: new Date() } });
      expect((await a.get(digestUrl(id))).status).toBe(404);
      expect((await a.put(digestUrl(id)).send(put(id))).status).toBe(404);
      expect((await a.delete(digestUrl(id))).status).toBe(404);
    });

    it('drops quote ids that are not own highlights of this link', async () => {
      const id = await linkOf();
      const other = await linkOf();
      const foreignLink = await linkOf(users.intruder.userId);
      const mine = await highlightOf(id);
      const elsewhere = await highlightOf(other);
      const theirs = await highlightOf(foreignLink, users.intruder.userId);
      const saved = await store(id, { quoteIds: [theirs, mine, elsewhere, randomUuidV7()] });
      expect(saved.quoteIds).toEqual([mine]);
      expect(
        (await t.db.prisma.linkDigest.findFirstOrThrow({ where: { linkId: id } })).quoteIds,
      ).toEqual([mine]);
    });
  });

  describe('read, write and delete', () => {
    it('reads null before the first save, then the saved digest', async () => {
      const id = await linkOf();
      const none = await a.get(digestUrl(id));
      expect(none.status).toBe(200);
      expect(none.text).toBe('');
      const saved = await store(id, { source: 'ai' });
      expect(saved).toMatchObject({
        kind: 'key-points',
        goal: '',
        points: ['Time matters.', 'Use the fridge.'],
        quoteIds: [],
        source: 'ai',
      });
      expect((await a.get(digestUrl(id))).body).toEqual(saved);
    });

    it('replaces the digest on PUT, keeps the goal only for the goal kind and trims points', async () => {
      const id = await linkOf();
      await store(id);
      const replaced = await store(id, {
        kind: 'goal',
        goal: '  learn   to bake ',
        points: ['  one  ', '   ', 'two'],
      });
      expect(replaced).toMatchObject({
        kind: 'goal',
        goal: 'learn to bake',
        points: ['one', 'two'],
      });
      const plain = await store(id, { kind: 'summary', goal: 'ignored' });
      expect(plain.goal).toBe('');
      expect(await t.db.prisma.linkDigest.count({ where: { linkId: id } })).toBe(1);
      expect(Date.parse(plain.updatedAt)).toBeGreaterThanOrEqual(Date.parse(replaced.updatedAt));
    });

    it('filters quote ids against the live highlights on every read', async () => {
      const id = await linkOf();
      const first = await highlightOf(id, owner(), 0);
      const second = await highlightOf(id, owner(), 10);
      await store(id, { quoteIds: [first, second] });
      expect(((await a.get(digestUrl(id))).body as LinkDigest).quoteIds).toEqual([first, second]);
      await t.db.prisma.highlight.delete({ where: { id: first } });
      expect(((await a.get(digestUrl(id))).body as LinkDigest).quoteIds).toEqual([second]);
    });

    it('removes the digest, idempotently, and answers 204', async () => {
      const id = await linkOf();
      await store(id);
      expect((await a.delete(digestUrl(id))).status).toBe(204);
      expect((await a.delete(digestUrl(id))).status).toBe(204);
      expect((await a.get(digestUrl(id))).text).toBe('');
    });

    it('refuses invalid bodies and unknown fields with 400', async () => {
      const id = await linkOf();
      const base = put(id);
      for (const body of [
        {},
        { ...base, kind: 'poem' },
        { ...base, source: 'robot' },
        { ...base, extra: 1 },
        { ...base, points: Array.from({ length: DIGEST_LIMIT.PointsMax + 1 }, () => 'p') },
        { ...base, points: ['x'.repeat(DIGEST_LIMIT.PointMax + 1)] },
        { ...base, points: ['bad\u0000'] },
        { ...base, points: [1] },
        { ...base, goal: 'x'.repeat(DIGEST_LIMIT.GoalMax + 1) },
        { ...base, quoteIds: ['not-a-uuid'] },
        {
          ...base,
          quoteIds: Array.from({ length: DIGEST_LIMIT.QuotesMax + 1 }, () => randomUuidV7()),
        },
      ]) {
        expect((await a.put(digestUrl(id)).send(body)).status).toBe(400);
      }
      const dup = randomUuidV7();
      expect((await a.put(digestUrl(id)).send({ ...base, quoteIds: [dup, dup] })).status).toBe(400);
      expect((await a.get(`/api/links/nope/digest`)).status).toBe(400);
      expect(await t.db.prisma.linkDigest.count()).toBe(0);
    });

    it('refuses a digest whose points are all blank, and keeps the stored one', async () => {
      const id = await linkOf();
      await store(id);
      for (const points of [[], ['', '   ']]) {
        const res = await a.put(digestUrl(id)).send(put(id, { points }));
        expect(res.status).toBe(400);
        expect((res.body as ApiError).message).toBe('Add at least one point');
      }
      expect(((await a.get(digestUrl(id))).body as LinkDigest).points).toEqual([
        'Time matters.',
        'Use the fridge.',
      ]);
    });

    it('rate limits writes with RATE_LIMIT.DigestWrite', async () => {
      const id = await linkOf();
      for (let i = 0; i < RATE_LIMIT.DigestWrite.limit; i += 1) {
        expect((await a.put(digestUrl(id)).send(put(id))).status).toBe(200);
      }
      expect((await a.put(digestUrl(id)).send(put(id))).status).toBe(429);
    });

    it('survives DELETE /api/ai/data together with the highlights', async () => {
      const id = await linkOf();
      const highlight = await highlightOf(id);
      await store(id, { quoteIds: [highlight] });
      await turnOn();
      await a.delete(AI_ENDPOINT.Data).expect(204);
      expect(await t.db.prisma.highlight.count({ where: { linkId: id } })).toBe(1);
      expect(((await a.get(digestUrl(id))).body as LinkDigest).quoteIds).toEqual([highlight]);
    });
  });

  describe('draft with AI', () => {
    const draft = (id: string, body: DraftDigestRequest, agent: TestAgent = a) =>
      agent.post(draftUrl(id)).send(body);

    it('answers a draft that is not stored and counts one question', async () => {
      const id = await linkOf();
      await turnOn();
      const fetcher = vi.spyOn(SafeFetcherService.prototype, 'fetch');
      const res = await draft(id, { kind: 'key-points' }).expect(200);
      const body = res.body as DraftDigestResponse;
      expect(body.status).toBe(DIGEST_DRAFT_STATUS.Ready);
      expect(body.digest).toMatchObject({
        kind: 'key-points',
        goal: '',
        points: [P1, P2],
        quoteIds: [],
        source: 'ai',
      });
      expect(await usage()).toBe(1);
      expect(await t.db.prisma.linkDigest.count()).toBe(0);
      expect(fetcher).not.toHaveBeenCalled();
    });

    it('keeps the goal for the goal kind and requires it', async () => {
      const id = await linkOf();
      await turnOn();
      expect(
        (
          (await draft(id, { kind: 'goal', goal: '  to  bake ' }).expect(200))
            .body as DraftDigestResponse
        ).digest?.goal,
      ).toBe('to bake');
      expect((await draft(id, { kind: 'goal' })).status).toBe(400);
      expect((await draft(id, { kind: 'goal', goal: '  ' })).status).toBe(400);
      expect(
        (
          (await draft(id, { kind: 'summary', goal: 'ignored' }).expect(200))
            .body as DraftDigestResponse
        ).digest?.goal,
      ).toBe('');
      expect((await draft(id, { kind: 'nope' as never })).status).toBe(400);
      expect((await draft(id, { kind: 'summary', extra: 1 } as never)).status).toBe(400);
    });

    it('refunds the question when the model fails or refuses', async () => {
      const id = await linkOf();
      await turnOn();
      for (const goal of ['please ai-fail', 'please ai-refuse']) {
        const res = await draft(id, { kind: 'goal', goal }).expect(200);
        expect(res.body).toEqual({ status: DIGEST_DRAFT_STATUS.Failed });
        expect(await usage()).toBe(0);
      }
      vi.spyOn(MockAiProvider.prototype, 'draftDigest').mockResolvedValueOnce({
        type: 'output',
        output: { points: [] },
      });
      expect((await draft(id, { kind: 'summary' }).expect(200)).body).toEqual({
        status: DIGEST_DRAFT_STATUS.Failed,
      });
      vi.spyOn(MockAiProvider.prototype, 'draftDigest').mockRejectedValueOnce(new Error('boom'));
      expect((await draft(id, { kind: 'summary' }).expect(200)).body).toEqual({
        status: DIGEST_DRAFT_STATUS.Failed,
      });
      expect(await usage()).toBe(0);
    });

    it('answers the quota status without a model call when the Ask allowance is used', async () => {
      const id = await linkOf();
      await turnOn();
      await t.db.prisma.$executeRaw`
        INSERT INTO ai_ask_usage (user_id, day, questions)
        VALUES (${owner()}::uuid, (now() AT TIME ZONE 'UTC')::date, 5)`;
      const spy = vi.spyOn(MockAiProvider.prototype, 'draftDigest');
      const res = await draft(id, { kind: 'summary' }).expect(200);
      expect(res.body).toEqual({ status: DIGEST_DRAFT_STATUS.Quota });
      expect(spy).not.toHaveBeenCalled();
      expect(await usage()).toBe(5);
      expect(
        (await t.db.prisma.aiSettings.findFirstOrThrow({ where: { userId: owner() } }))
          .askLeaseUntil,
      ).toBeNull();
    });

    it('takes the Ask lease: 409 while another question runs, and releases it afterwards', async () => {
      const id = await linkOf();
      await turnOn();
      await t.db.prisma.aiSettings.update({
        where: { userId: owner() },
        data: { askLeaseUntil: new Date(Date.now() + 20_000) },
      });
      const spy = vi.spyOn(MockAiProvider.prototype, 'draftDigest');
      const busy = await draft(id, { kind: 'summary' });
      expect(busy.status).toBe(409);
      expect((busy.body as ApiError).message).toBe('Another question is still running');
      expect(spy).not.toHaveBeenCalled();
      expect(await usage()).toBe(0);
      await t.db.prisma.aiSettings.update({
        where: { userId: owner() },
        data: { askLeaseUntil: null },
      });
      await draft(id, { kind: 'summary' }).expect(200);
      expect(
        (await t.db.prisma.aiSettings.findFirstOrThrow({ where: { userId: owner() } }))
          .askLeaseUntil,
      ).toBeNull();
    });

    it('gives up at the deadline, answers failed and refunds', async () => {
      const id = await linkOf();
      await turnOn();
      const limit = DIGEST_DRAFT_LIMIT as { DeadlineMs: number };
      const original = limit.DeadlineMs;
      limit.DeadlineMs = 30;
      try {
        vi.spyOn(MockAiProvider.prototype, 'draftDigest').mockImplementation(
          () =>
            new Promise((resolve) =>
              setTimeout(() => resolve({ type: 'output', output: { points: ['late'] } }), 300),
            ),
        );
        const res = await draft(id, { kind: 'summary' }).expect(200);
        expect(res.body).toEqual({ status: DIGEST_DRAFT_STATUS.Failed });
        expect(await usage()).toBe(0);
      } finally {
        limit.DeadlineMs = original;
      }
    });

    it('answers 409 while AI or Ask is off and for a link without a stored copy', async () => {
      const id = await linkOf();
      expect((await draft(id, { kind: 'summary' })).status).toBe(409);
      await turnOn(a, { ask: false });
      expect((await draft(id, { kind: 'summary' })).status).toBe(409);
      await turnOn(a, { ask: true });
      const bare = await linkOf(owner(), false);
      const res = await draft(bare, { kind: 'summary' });
      expect(res.status).toBe(409);
      expect((res.body as ApiError).message).toBe('This link has no saved copy');
      expect(await usage()).toBe(0);
    });

    it('logs the outcome and counts, never the goal or the points', async () => {
      const id = await linkOf();
      await turnOn();
      const log = vi.spyOn(Logger.prototype, 'log');
      await draft(id, { kind: 'goal', goal: 'secret goal words' }).expect(200);
      const lines = log.mock.calls.map((call) => String(call[0]));
      expect(lines.some((line) => line.startsWith('Digest draft: ready'))).toBe(true);
      for (const line of lines) {
        expect(line).not.toContain('secret goal');
        expect(line).not.toContain('Good bread');
      }
    });
  });
});
