import {
  DEMO_LIMIT,
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  LINK_SHARE_ERROR_MESSAGE,
  type Highlight,
  type LinkHighlightsResponse,
  type LinkShareResponse,
  type SaveSharedHighlightsResponse,
} from '@shelfmark/contracts';
import { vi } from 'vitest';
import { signInDemo } from '../../../test-utils/sign-in-demo';
import { createAuthTestApp } from '../../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../../test-utils/isolation/create-isolation-users';
import { anonymous, asUser } from '../../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../../test-utils/reset-rate-limits';
import { seedLink } from '../../../test-utils/seed-link';
import { copyOf, rangeOf, seedLinkWithCopy } from '../../../test-utils/seed-link-with-copy';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { SafeFetcherService } from '../../fetcher/safe-fetcher.service';

const P1 = 'Good bread needs time more than it needs skill.';
const P2 = 'Start with a simple dough: flour, water, salt and a little yeast.';
const P3 = 'Put the covered bowl in the fridge and forget about it until morning.';
const ARTICLE = copyOf([P1, P2, P3]);
const URL = 'https://bread.example/guide';
const PAGE = '<html><head><title>Bread guide</title></head></html>';

describe('shared highlights: Save to my shelf', () => {
  const fetch = vi.fn<SafeFetcherService['fetch']>();
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;
  let b: TestAgent;
  let guest: TestAgent;
  let linkId: string;
  let ids: string[];
  let thirdId: string;
  let token: string;

  beforeAll(async () => {
    t = await createAuthTestApp({
      overrides: [{ provide: SafeFetcherService, useValue: { fetch } }],
    });
  });

  beforeEach(async () => {
    fetch.mockReset();
    fetch.mockResolvedValue({ finalUrl: URL, status: 200, contentType: 'text/html', body: PAGE });
    resetRateLimits(t.app);
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
    b = asUser(t.app, users.intruder);
    guest = anonymous(t.app);
    await t.db.prisma.user.update({
      where: { id: users.owner.userId },
      data: { name: 'Dmytro Secret-Surname' },
    });
    linkId = await seedLinkWithCopy(t.db.prisma, users.owner.userId, ARTICLE, {
      title: 'The bread guide',
      url: URL,
    });
    ids = [await highlight(P2, 'second note'), await highlight(P1, 'first note')];
    thirdId = await highlight(P3, 'not shared');
    token = await putShare();
  });

  afterEach(async () => {
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  async function highlight(quote: string, note: string): Promise<string> {
    const res = await a
      .post(`/api/links/${linkId}/highlights`)
      .send({ ...rangeOf(ARTICLE, quote), text: quote, note })
      .expect(201);
    return (res.body as Highlight).id;
  }

  async function putShare(
    flags: { showNotes?: boolean; showName?: boolean } = {},
  ): Promise<string> {
    const res = await a
      .put(`/api/links/${linkId}/share`)
      .send({
        highlightIds: ids.slice(0, 2),
        showNotes: true,
        showName: true,
        showDigest: false,
        ...flags,
      })
      .expect(200);
    return (res.body as LinkShareResponse).token as string;
  }

  const save = (agent: TestAgent = b, value = token) =>
    agent.post(`/api/shared-highlights/${value}/save`);
  const saved = async (agent: TestAgent = b): Promise<SaveSharedHighlightsResponse> =>
    (await save(agent).expect(200)).body as SaveSharedHighlightsResponse;
  const rows = (userId: string) =>
    t.db.prisma.highlight.findMany({
      where: { userId },
      orderBy: [{ startOffset: 'asc' }, { id: 'asc' }],
    });

  it('a guest is 401 and nothing is created', async () => {
    const res = await save(guest);
    expect(res.status).toBe(401);
    expect(await t.db.prisma.link.count({ where: { userId: users.intruder.userId } })).toBe(0);
  });

  it('saves a new link (Unsorted) with the passages as received snapshots', async () => {
    const result = await saved();
    expect(result).toEqual({ linkId: expect.any(String), created: true, added: 2 });
    expect(result.linkId).not.toBe(linkId);

    const link = await t.db.prisma.link.findUniqueOrThrow({ where: { id: result.linkId } });
    expect(link).toMatchObject({ userId: users.intruder.userId, url: URL, folderId: null });

    const list = (await b.get(`/api/links/${result.linkId}/highlights`).expect(200))
      .body as LinkHighlightsResponse;
    expect(list.items.map((item) => item.text)).toEqual([P1, P2]);
    expect(list.items).toMatchObject([
      { origin: HIGHLIGHT_ORIGIN.Received, fromName: 'Dmytro', note: 'first note' },
      { origin: HIGHLIGHT_ORIGIN.Received, fromName: 'Dmytro', note: 'second note' },
    ]);
    // Nothing of the sender leaks into the recipient's rows or the response.
    const body = JSON.stringify(list);
    for (const secret of [...ids, linkId, users.owner.userId, 'Secret-Surname', 'not shared']) {
      expect(body, secret).not.toContain(secret);
    }
    // The sender's own library is untouched.
    expect(await t.db.prisma.highlight.count({ where: { userId: users.owner.userId } })).toBe(3);
  });

  it('applies only the rule tags of the recipient, never a rule folder', async () => {
    const folder = await t.db.prisma.folder.create({
      data: { userId: users.intruder.userId, name: 'Rule folder' },
    });
    await t.db.prisma.linkRule.create({
      data: {
        userId: users.intruder.userId,
        domain: 'bread.example',
        folderId: folder.id,
        tagNames: ['baking'],
      },
    });
    const { linkId: copyId } = await saved();
    const link = await t.db.prisma.link.findUniqueOrThrow({
      where: { id: copyId },
      include: { tags: { include: { tag: true } } },
    });
    expect(link.folderId).toBeNull();
    expect(link.tags.map((entry) => entry.tag.name)).toEqual(['baking']);
  });

  it('leaves out the name and the notes the share does not show', async () => {
    await putShare({ showName: false, showNotes: false });
    const { linkId: copyId } = await saved();
    expect(await rows(users.intruder.userId)).toMatchObject([
      { linkId: copyId, fromName: null, note: null },
      { linkId: copyId, fromName: null, note: null },
    ]);
  });

  it('keeps the name at save time even when it changes or is hidden later', async () => {
    await saved();
    await putShare({ showName: false });
    await t.db.prisma.user.update({ where: { id: users.owner.userId }, data: { name: 'Zed' } });
    expect((await rows(users.intruder.userId)).map((row) => row.fromName)).toEqual([
      'Dmytro',
      'Dmytro',
    ]);
  });

  it('never saves an e-mail looking name', async () => {
    await t.db.prisma.user.update({
      where: { id: users.owner.userId },
      data: { name: 'dmytro@example.com' },
    });
    await saved();
    expect((await rows(users.intruder.userId)).map((row) => row.fromName)).toEqual([null, null]);
  });

  it('attaches the copies to the link the recipient already has, anchored on its copy', async () => {
    const own = await seedLinkWithCopy(t.db.prisma, users.intruder.userId, ARTICLE, {
      url: `${URL}?utm_source=mail`,
      title: 'Mine',
    });
    const result = await saved();
    expect(result).toEqual({ linkId: own, created: false, added: 2 });
    expect(await t.db.prisma.link.count({ where: { userId: users.intruder.userId } })).toBe(1);
    expect(fetch).not.toHaveBeenCalled();
    const stored = await rows(users.intruder.userId);
    expect(stored).toMatchObject([
      { anchored: true, text: P1, origin: HIGHLIGHT_ORIGIN.Received },
      { anchored: true, text: P2, origin: HIGHLIGHT_ORIGIN.Received },
    ]);
    expect(stored[0]?.startOffset).toBe(rangeOf(ARTICLE, P1).startOffset);
  });

  it('a trashed copy of the URL is not reused', async () => {
    const trashed = await seedLink(t.db.prisma, users.intruder.userId, { url: URL });
    await t.db.prisma.link.update({ where: { id: trashed }, data: { deletedAt: new Date() } });
    const result = await saved();
    expect(result.created).toBe(true);
    expect(result.linkId).not.toBe(trashed);
  });

  it('saving after the saved link went to Trash makes a new link, again and again', async () => {
    let previous = (await saved()).linkId;
    for (let round = 0; round < 2; round++) {
      await t.db.prisma.link.update({ where: { id: previous }, data: { deletedAt: new Date() } });
      const next = await saved();
      expect(next.created).toBe(true);
      expect(next.linkId).not.toBe(previous);
      previous = next.linkId;
    }
  });

  it('saving again adds nothing, also after the share changed or was stopped', async () => {
    const first = await saved();
    expect(first.added).toBe(2);
    expect(await saved()).toEqual({ linkId: first.linkId, created: false, added: 0 });
    expect(await t.db.prisma.link.count({ where: { userId: users.intruder.userId } })).toBe(1);
    expect(await rows(users.intruder.userId)).toHaveLength(2);

    // Another passage added to the share later: only that one is new.
    ids = [...ids, thirdId];
    await a
      .put(`/api/links/${linkId}/share`)
      .send({ highlightIds: ids, showNotes: true, showName: true, showDigest: false })
      .expect(200);
    expect(await saved()).toEqual({ linkId: first.linkId, created: false, added: 1 });
    expect(await rows(users.intruder.userId)).toHaveLength(3);

    // Stopping the share does not reach into the recipient's library.
    await a.delete(`/api/links/${linkId}/share`).expect(204);
    expect(await rows(users.intruder.userId)).toHaveLength(3);
    expect((await save()).status).toBe(404);
  });

  it('two saves at once add each passage once', async () => {
    const results = await Promise.all([save(), save()]);
    for (const res of results) expect(res.status).toBe(200);
    expect(await t.db.prisma.link.count({ where: { userId: users.intruder.userId } })).toBe(1);
    expect(await rows(users.intruder.userId)).toHaveLength(2);
  });

  it('received copies are read-only; Remove works and a share cannot pick them', async () => {
    const { linkId: copyId } = await saved();
    const [first] = (
      (await b.get(`/api/links/${copyId}/highlights`).expect(200)).body as LinkHighlightsResponse
    ).items;
    if (first === undefined) throw new Error('no received highlight');
    await b.patch(`/api/highlights/${first.id}`).send({ note: 'mine now' }).expect(404);
    await b
      .put(`/api/links/${copyId}/share`)
      .send({ highlightIds: [first.id], showNotes: true, showName: true, showDigest: false })
      .expect(404);
    await b.delete(`/api/highlights/${first.id}`).expect(204);
    expect(await rows(users.intruder.userId)).toHaveLength(1);
  });

  it('the owner saving their own page changes nothing', async () => {
    const before = await t.db.prisma.highlight.count();
    expect(await saved(a)).toEqual({ linkId, created: false, added: 0 });
    expect(await t.db.prisma.highlight.count()).toBe(before);
  });

  it('every miss is the same 404 for a signed-in user', async () => {
    const unknown = await save(b, 'AAAAAAAAAAAAAAAAAAAAAA');
    expect(unknown.status).toBe(404);
    expect((unknown.body as { message: string }).message).toBe(LINK_SHARE_ERROR_MESSAGE.NotFound);
    expect((await save(b, 'short')).status).toBe(404);
    await t.db.prisma.link.update({ where: { id: linkId }, data: { deletedAt: new Date() } });
    expect((await save()).status).toBe(404);
    expect(await t.db.prisma.link.count({ where: { userId: users.intruder.userId } })).toBe(0);
  });

  it('leaves out the passages beyond the per-link cap', async () => {
    const copyId = await seedLink(t.db.prisma, users.intruder.userId, { url: URL });
    await t.db.prisma.highlight.createMany({
      data: Array.from({ length: HIGHLIGHT_LIMIT.PerLinkMax - 1 }, (_, n) => ({
        userId: users.intruder.userId,
        linkId: copyId,
        text: `row ${n}`,
        startOffset: n,
        endOffset: n + 1,
        textHash: 'd'.repeat(64),
      })),
    });
    expect(await saved()).toEqual({ linkId: copyId, created: false, added: 1 });
    expect(await saved()).toEqual({ linkId: copyId, created: false, added: 0 });
  });

  /** Rows straight into the table (caps): `count` own highlights of `userId` on `linkId`. */
  async function fill(userId: string, linkId: string, count: number): Promise<void> {
    await t.db.prisma.$executeRaw`
      INSERT INTO highlights (id, user_id, link_id, text, start_offset, end_offset, text_hash)
      SELECT gen_random_uuid(), ${userId}::uuid, ${linkId}::uuid, 'row ' || g, g, g + 1,
             repeat('e', 64)
      FROM generate_series(1, ${count}::int) AS g`;
  }

  it('leaves out the passages beyond the per-user cap', async () => {
    const other = await seedLink(t.db.prisma, users.intruder.userId, {
      url: 'https://other.test/',
    });
    const total = HIGHLIGHT_LIMIT.PerUserMax - 1;
    // Spread over links so the per-link cap is not the one that bites.
    for (let left = total, n = 0; left > 0; n++) {
      const chunk = Math.min(left, HIGHLIGHT_LIMIT.PerLinkMax);
      await fill(
        users.intruder.userId,
        n === 0 ? other : await seedLink(t.db.prisma, users.intruder.userId),
        chunk,
      );
      left -= chunk;
    }
    const result = await saved();
    expect(result.added).toBe(1);
    expect(await t.db.prisma.highlight.count({ where: { userId: users.intruder.userId } })).toBe(
      HIGHLIGHT_LIMIT.PerUserMax,
    );
    expect(await saved()).toMatchObject({ added: 0 });
  });

  it('holds a demo user to the demo highlight cap', async () => {
    const demo = await signInDemo(t.app, t.baseUrl);
    const demoAgent = asUser(t.app, demo);
    const parking = await seedLink(t.db.prisma, demo.userId, { url: 'https://parking.test/' });
    const held = await t.db.prisma.highlight.count({ where: { userId: demo.userId } });
    await fill(demo.userId, parking, DEMO_LIMIT.MaxHighlights - 1 - held);
    expect((await saved(demoAgent)).added).toBe(1);
    expect(await t.db.prisma.highlight.count({ where: { userId: demo.userId } })).toBe(
      DEMO_LIMIT.MaxHighlights,
    );
  });

  it(`answers 429 after RATE_LIMIT.SharedSave saves`, async () => {
    for (let n = 0; n < RATE_LIMIT.SharedSave.limit; n++) await save().expect(200);
    await save().expect(429);
  });
});
