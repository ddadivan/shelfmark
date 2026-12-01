import { randomUUID } from 'node:crypto';
import {
  AI_ENDPOINT,
  IMPORT_AI_STATE,
  IMPORT_ENDPOINT,
  IMPORT_SOURCE,
  type ImportGroupLink,
  type LinkResponse,
  type StartImportResponse,
} from '@shelfmark/contracts';
import { AwaitableDeferrer } from '../../test-utils/awaitable-deferrer';
import { createAuthTestApp } from '../../test-utils/auth-test-app';
import { asUser } from '../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../test-utils/models/auth-test-app.interface';
import type { TestAgent } from '../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../test-utils/reset-rate-limits';
import { seedLink } from '../../test-utils/seed-link';
import { signInAs } from '../../test-utils/sign-in-as';
import { AiBackgroundService } from './background/ai-background.service';
import { AiEmbedService } from './embeddings/ai-embed.service';
import { AI_ENV } from './models/ai-env.const';
import { MockAiProvider } from './providers/mock-ai.provider';

const BASE = IMPORT_ENDPOINT.Base;

/**
 * A fresh account as production creates it (ADR 0063 section 7): no `ai_settings` row yet, AI on.
 * Every path that reads or updates the row must work for it, and write `enabled = true` itself (the
 * column default stays false until only the new code runs).
 */
describe('AI on by default: a fresh account with no settings row', () => {
  let t: AuthTestApp;
  let agent: TestAgent;
  let userId: string;
  const deferrer = new AwaitableDeferrer();

  beforeAll(async () => {
    t = await createAuthTestApp({
      env: { [AI_ENV.FullAccessEmails]: undefined },
      overrides: [{ provide: AiBackgroundService, useValue: deferrer }],
    });
  });

  beforeEach(async () => {
    resetRateLimits(t.app);
    const user = await signInAs(t.app, t.baseUrl, {
      email: 'fresh@example.com',
      name: 'Fresh',
      aiOn: true,
    });
    userId = user.userId;
    agent = asUser(t.app, user);
    await t.db.prisma.user.update({ where: { id: userId }, data: { aiPack: true } });
    expect(await row()).toBeNull();
  });

  afterEach(async () => {
    deferrer.clear();
    vi.restoreAllMocks();
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  const row = () => t.db.prisma.aiSettings.findUnique({ where: { userId } });

  it('enqueues the AI job of a saved link and writes the row with AI on', async () => {
    const saved = (
      await agent
        .post('/api/links')
        .send({ url: 'https://example.com/design', title: 'Design systems' })
        .expect(201)
    ).body as LinkResponse;
    const jobs = await t.db.prisma.aiJob.findMany({ where: { linkId: saved.id } });
    expect(jobs).toHaveLength(1);
    expect(await row()).toMatchObject({ enabled: true, enabledAt: null, announcementSeenAt: null });
  });

  it('writes the row on an embed kick (the pass itself waits for the notice, see below)', async () => {
    await seedLink(t.db.prisma, userId, { title: 'Embed me' });
    await t.app.get(AiEmbedService).kick(userId);
    expect(await row()).toMatchObject({ enabled: true, meaningSearch: true });
  });

  it('takes the units of an import grouping instead of answering AiUnavailable', async () => {
    const links: ImportGroupLink[] = Array.from({ length: 6 }, (_, i) => ({
      title: `Ramen number ${i}`,
      url: `https://noodles.example/${i}`,
    }));
    await agent.post(IMPORT_ENDPOINT.Groups).send({ links, folderNames: [] }).expect(200);
    expect(await row()).toMatchObject({ enabled: true, backfillUsed: 6, importAiPrepaid: 6 });
  });

  it('begins the import AI pass once the notice is seen', async () => {
    await agent.patch(AI_ENDPOINT.Settings).send({ announcementSeen: true }).expect(200);
    const created = (
      await agent
        .post(BASE)
        .send({
          source: IMPORT_SOURCE.Browser,
          fileName: 'bookmarks.html',
          folders: [],
          aiPass: true,
        })
        .expect(201)
    ).body as StartImportResponse;
    await agent
      .post(`${BASE}/${created.id}${IMPORT_ENDPOINT.Links}`)
      .send({
        items: [0, 1, 2].map((i) => ({
          url: `https://pass.example/${i}`,
          idempotencyKey: randomUUID(),
          title: `Design systems ${i}`,
        })),
      })
      .expect(200);
    await agent
      .post(`${BASE}/${created.id}${IMPORT_ENDPOINT.Finish}`)
      .send({ skipped: 0, failed: 0 })
      .expect(204);
    const record = await t.db.prisma.import.findUniqueOrThrow({ where: { id: created.id } });
    expect(record).toMatchObject({ aiState: IMPORT_AI_STATE.Running, aiTotal: 3 });
    expect(await row()).toMatchObject({ enabled: true, backfillState: 'running' });
  });

  describe('the notice comes first (ADR 0063 section 7)', () => {
    const save = async (): Promise<LinkResponse> =>
      (
        await agent
          .post('/api/links')
          .send({ url: 'https://example.com/design', title: 'Design systems' })
          .expect(201)
      ).body as LinkResponse;
    const markSeen = () =>
      agent.patch(AI_ENDPOINT.Settings).send({ announcementSeen: true }).expect(200);

    it('holds a saved link while the notice is unseen: no provider call, then it runs once seen', async () => {
      const provider = vi.spyOn(MockAiProvider.prototype, 'runLinkJob');
      const saved = await save();
      await deferrer.flush();
      const [job] = await t.db.prisma.aiJob.findMany({ where: { linkId: saved.id } });
      expect(job).toMatchObject({ status: 'pending', attempts: 0 });
      // The catch-up of the tick leaves it too, however stale it is.
      await t.db.prisma.aiJob.update({
        where: { id: job.id },
        data: { updatedAt: new Date(Date.now() - 600_000) },
      });
      await agent.post(AI_ENDPOINT.Tick).expect(200);
      await deferrer.flush();
      expect(provider).not.toHaveBeenCalled();
      expect(await t.db.prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({
        status: 'pending',
        attempts: 0,
      });

      await markSeen();
      await agent.post(AI_ENDPOINT.Tick).expect(200);
      await deferrer.flush();
      expect(provider).toHaveBeenCalledTimes(1);
      expect(await t.db.prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({
        status: 'done',
      });
    });

    it('holds the embed pass and the draft too, and runs the pass once seen', async () => {
      await seedLink(t.db.prisma, userId, { title: 'Embed me' });
      await t.app.get(AiEmbedService).kick(userId);
      expect(deferrer.size).toBe(0);
      expect(await t.app.get(AiEmbedService).usersWithCandidates(10)).toEqual([]);
      const draft = await agent
        .post(AI_ENDPOINT.Drafts)
        .send({ draftId: randomUUID(), url: 'https://example.com/draft' })
        .expect(202);
      expect(draft.body).toMatchObject({ status: 'skipped', reason: 'off' });

      await markSeen();
      await t.app.get(AiEmbedService).kick(userId);
      expect(deferrer.size).toBe(1);
      expect(await t.app.get(AiEmbedService).usersWithCandidates(10)).toEqual([userId]);
    });

    it('skips the import AI pass while the notice is unseen', async () => {
      const created = (
        await agent
          .post(BASE)
          .send({ source: IMPORT_SOURCE.Browser, fileName: 'b.html', folders: [], aiPass: true })
          .expect(201)
      ).body as StartImportResponse;
      await agent
        .post(`${BASE}/${created.id}${IMPORT_ENDPOINT.Links}`)
        .send({
          items: [{ url: 'https://pass.example/1', idempotencyKey: randomUUID(), title: 'One' }],
        })
        .expect(200);
      await agent
        .post(`${BASE}/${created.id}${IMPORT_ENDPOINT.Finish}`)
        .send({ skipped: 0, failed: 0 })
        .expect(204);
      expect(
        await t.db.prisma.import.findUniqueOrThrow({ where: { id: created.id } }),
      ).toMatchObject({ aiState: IMPORT_AI_STATE.Skipped });
    });

    it('does not hold an account that turned AI on itself', async () => {
      await agent.patch(AI_ENDPOINT.Settings).send({ enabled: true }).expect(200);
      const provider = vi.spyOn(MockAiProvider.prototype, 'runLinkJob');
      await save();
      await deferrer.flush();
      expect(provider).toHaveBeenCalledTimes(1);
    });
  });
});
