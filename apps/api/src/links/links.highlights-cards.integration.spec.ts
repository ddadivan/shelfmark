import {
  LINKS_BATCH_UPDATE_ENDPOINT,
  PIN_ENDPOINT,
  REDISCOVER_ENDPOINT,
  REMINDER_ENDPOINT,
  SAVED_VIEW_ENDPOINT,
  type LinkResponse,
  type ListLinksResponse,
  type ListPinsResponse,
  type ListRemindersResponse,
  type RediscoverResponse,
  type SavedViewResponse,
  type UpdateLinksBatchResponse,
} from '@shelfmark/contracts';
import { createAuthTestApp } from '../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../test-utils/isolation/create-isolation-users';
import { asUser } from '../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../test-utils/reset-rate-limits';
import { seedLink } from '../../test-utils/seed-link';
import { PrismaService } from '../prisma/prisma.service';

const HASH = 'f'.repeat(64);
const DAY = 86_400_000;

describe('highlight summaries on every card path', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;

  beforeAll(async () => {
    t = await createAuthTestApp();
  });

  beforeEach(async () => {
    resetRateLimits(t.app);
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  const mark = (userId: string, linkId: string, text: string, startOffset = 0) =>
    t.db.prisma.highlight.create({
      data: {
        userId,
        linkId,
        text,
        startOffset,
        endOffset: startOffset + text.length,
        textHash: HASH,
      },
    });
  const owner = (): string => users.owner.userId;

  it('uses one grouped query for a folder page with pinned links (the merge path)', async () => {
    const folder = await t.db.prisma.folder.create({ data: { userId: owner(), name: 'F' } });
    for (let index = 0; index < 4; index++) {
      const id = await seedLink(t.db.prisma, owner(), { folderId: folder.id, title: `L${index}` });
      await mark(owner(), id, `passage ${index}`);
      if (index < 2) {
        await t.db.prisma.link.update({ where: { id }, data: { pinnedInFolderAt: new Date() } });
      }
    }
    const spy = vi.spyOn(t.app.get(PrismaService), '$queryRaw');
    const page = (await a.get(`/api/links?folderId=${folder.id}`).expect(200))
      .body as ListLinksResponse;
    expect(page.pinned).toHaveLength(2);
    expect(page.items).toHaveLength(2);
    expect([...page.pinned, ...page.items].every((item) => item.highlights?.count === 1)).toBe(
      true,
    );
    const onHighlights = spy.mock.calls.filter(([sql]) =>
      (sql as unknown as readonly string[]).join('').includes('"highlights"'),
    );
    expect(onHighlights).toHaveLength(1);
  });

  it('keeps the view count equal to the hasHighlights list, with foreign highlights around', async () => {
    const ids = [
      await seedLink(t.db.prisma, owner(), { title: 'one' }),
      await seedLink(t.db.prisma, owner(), { title: 'two' }),
    ];
    await seedLink(t.db.prisma, owner(), { title: 'none' });
    await mark(owner(), ids[0] ?? '', 'a');
    await mark(owner(), ids[0] ?? '', 'b', 10);
    await mark(owner(), ids[1] ?? '', 'c');
    const foreign = await seedLink(t.db.prisma, users.intruder.userId, { title: 'foreign' });
    await mark(users.intruder.userId, foreign, 'x');
    await mark(users.intruder.userId, foreign, 'y', 10);

    const view = (
      await a
        .post(SAVED_VIEW_ENDPOINT)
        .send({ name: 'Marked', query: { scope: 'all', hasHighlights: true } })
        .expect(201)
    ).body as SavedViewResponse;
    const list = (await a.get('/api/links?hasHighlights=true').expect(200))
      .body as ListLinksResponse;
    expect(view.count).toBe(2);
    expect(list.items).toHaveLength(view.count);
  });

  it('keeps the summary in a bulk update result', async () => {
    const id = await seedLink(t.db.prisma, owner(), { title: 'Bulk' });
    await mark(owner(), id, 'kept');
    const res = (
      await a
        .post(LINKS_BATCH_UPDATE_ENDPOINT)
        .send({ ids: [id], isFavorite: true })
        .expect(200)
    ).body as UpdateLinksBatchResponse;
    expect(res.links[0]?.highlights).toEqual({ count: 1, first: 'kept' });
  });

  it('returns summaries on pins, rediscover and reminders', async () => {
    const pinned = await seedLink(t.db.prisma, owner(), { title: 'Pinned' });
    await t.db.prisma.link.update({ where: { id: pinned }, data: { pinnedPosition: 0 } });
    await mark(owner(), pinned, 'pin passage');
    const pins = (await a.get(PIN_ENDPOINT).expect(200)).body as ListPinsResponse;
    expect(pins.items[0]?.link?.highlights).toEqual({ count: 1, first: 'pin passage' });

    const old = await seedLink(t.db.prisma, owner(), {
      title: 'Old',
      createdAt: new Date(Date.now() - 60 * DAY),
    });
    await mark(owner(), old, 'old passage');
    for (const title of ['Old two', 'Old three']) {
      await seedLink(t.db.prisma, owner(), {
        title,
        createdAt: new Date(Date.now() - 60 * DAY),
      });
    }
    const picks = (await a.get(REDISCOVER_ENDPOINT.Block).expect(200)).body as RediscoverResponse;
    expect(picks.items.find((item) => item.id === old)?.highlights).toEqual({
      count: 1,
      first: 'old passage',
    });

    const remind = (
      await a
        .put(`${REMINDER_ENDPOINT.Base}/${pinned}`)
        .send({ remindAt: new Date(Date.now() + DAY).toISOString() })
        .expect(200)
    ).body as LinkResponse;
    expect(remind.highlights?.count).toBe(1);
    const reminders = (await a.get(REMINDER_ENDPOINT.Base).expect(200))
      .body as ListRemindersResponse;
    expect(reminders.upcoming[0]?.highlights?.count).toBe(1);
  });
});
