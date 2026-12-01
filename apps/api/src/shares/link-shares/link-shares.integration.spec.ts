import { randomBytes } from 'node:crypto';
import {
  HIGHLIGHT_ERROR_MESSAGE,
  LINK_ERROR_MESSAGE,
  LINK_SHARE_ERROR_MESSAGE,
  LINK_SHARE_LIMIT,
  SHARE_TOKEN_PATTERN,
  type ApiError,
  type Highlight,
  type LinkShareResponse,
} from '@shelfmark/contracts';
import { createAuthTestApp } from '../../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../../test-utils/isolation/create-isolation-users';
import { expectIsolated } from '../../../test-utils/isolation/expect-isolated';
import { randomUuidV7 } from '../../../test-utils/isolation/random-uuid-v7';
import { asUser } from '../../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../../test-utils/reset-rate-limits';
import { copyOf, rangeOf, seedLinkWithCopy } from '../../../test-utils/seed-link-with-copy';
import { seedLink } from '../../../test-utils/seed-link';
import { signInDemo } from '../../../test-utils/sign-in-demo';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';

const P1 = 'Good bread needs time more than it needs skill.';
const P2 = 'Start with a simple dough: flour, water, salt and a little yeast.';
const P3 = 'Put the covered bowl in the fridge and forget about it until morning.';
const ARTICLE = copyOf([P1, P2, P3]);

const body = (highlightIds: string[], extra: Partial<LinkShareResponse> = {}) => ({
  highlightIds,
  showNotes: true,
  showName: true,
  showDigest: false,
  ...extra,
});

describe('link shares: owner routes', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;
  let b: TestAgent;

  beforeAll(async () => {
    t = await createAuthTestApp();
  });

  beforeEach(async () => {
    resetRateLimits(t.app);
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
    b = asUser(t.app, users.intruder);
  });

  afterEach(async () => {
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  const share = (linkId: string): string => `/api/links/${linkId}/share`;
  const message = (res: { body: unknown }): string => String((res.body as ApiError).message);

  const linkWithCopy = (userId = users.owner.userId): Promise<string> =>
    seedLinkWithCopy(t.db.prisma, userId, ARTICLE);

  async function highlight(linkId: string, quote: string, agent: TestAgent = a): Promise<string> {
    const res = await agent
      .post(`/api/links/${linkId}/highlights`)
      .send({ ...rangeOf(ARTICLE, quote), text: quote })
      .expect(201);
    return (res.body as Highlight).id;
  }

  async function received(userId: string, linkId: string): Promise<string> {
    const row = await t.db.prisma.highlight.create({
      data: {
        userId,
        linkId,
        text: 'from a friend',
        startOffset: 0,
        endOffset: 13,
        textHash: 'a'.repeat(64),
        origin: 'received',
        fromName: 'Sam',
      },
    });
    return row.id;
  }

  /** `count` more shares of the owner straight into the tables (each with one pick). */
  async function seedShares(count: number): Promise<void> {
    for (let n = 1; n <= count; n++) {
      const linkId = await seedLink(t.db.prisma, users.owner.userId);
      const row = await t.db.prisma.highlight.create({
        data: {
          userId: users.owner.userId,
          linkId,
          text: `row ${n}`,
          startOffset: 0,
          endOffset: 5,
          textHash: 'b'.repeat(64),
        },
      });
      const created = await t.db.prisma.linkShare.create({
        data: {
          userId: users.owner.userId,
          linkId,
          token: `t${String(n).padStart(9, '0')}${randomBytes(6).toString('hex')}`,
        },
      });
      await t.db.prisma.linkShareHighlight.create({
        data: { shareId: created.id, highlightId: row.id, userId: users.owner.userId, linkId },
      });
    }
  }

  it('data isolation of the share', async () => {
    let highlightId = '';
    let linkId = '';
    let intruderLink = '';
    await expectIsolated(t.app, users, {
      create: async (owner) => {
        linkId = await linkWithCopy();
        intruderLink = await linkWithCopy(users.intruder.userId);
        highlightId = await highlight(linkId, P1, owner);
        await owner
          .put(share(linkId))
          .send(body([highlightId]))
          .expect(200);
        return linkId;
      },
      read: (agent, id) => agent.get(share(id)),
      update: (agent, id) => agent.put(share(id)).send(body([highlightId], { showNotes: false })),
      remove: (agent, id) => agent.delete(share(id)),
      // The intruder shares his own link but names the owner's highlight (or a missing one).
      reference: (agent, id) =>
        agent.put(share(intruderLink)).send(body([id === linkId ? highlightId : id])),
      skip: { list: 'there is no list of shares' },
    });
    const row = await t.db.prisma.linkShare.findFirstOrThrow({ where: { linkId } });
    expect(row.showNotes).toBe(true);
    expect(await t.db.prisma.linkShareHighlight.count({ where: { shareId: row.id } })).toBe(1);
    expect(await t.db.prisma.linkShare.count({ where: { linkId: intruderLink } })).toBe(0);
  });

  it('GET answers enabled: false with the defaults when nothing is shared', async () => {
    const id = await linkWithCopy();
    const res = await a.get(share(id)).expect(200);
    expect(res.body).toEqual({
      enabled: false,
      token: null,
      path: null,
      highlightIds: [],
      showNotes: true,
      showName: true,
      showDigest: false,
      updatedAt: null,
    });
  });

  it('PUT creates a share with a token, GET reads it, the token never changes', async () => {
    const id = await linkWithCopy();
    const h1 = await highlight(id, P2);
    const h2 = await highlight(id, P1);
    const created = (
      await a
        .put(share(id))
        .send(body([h1, h2]))
        .expect(200)
    ).body as LinkShareResponse;
    expect(created.enabled).toBe(true);
    expect(created.token).toMatch(SHARE_TOKEN_PATTERN);
    expect(created.path).toBe(`/s/${created.token}`);
    // Reading order, not request order.
    expect(created.highlightIds).toEqual([h2, h1]);

    const changed = (
      await a
        .put(share(id))
        .send(body([h1], { showNotes: false, showName: false, showDigest: true }))
        .expect(200)
    ).body as LinkShareResponse;
    expect(changed).toMatchObject({
      token: created.token,
      highlightIds: [h1],
      showNotes: false,
      showName: false,
      showDigest: true,
    });
    expect((await a.get(share(id)).expect(200)).body).toEqual(changed);
    expect(await t.db.prisma.linkShare.count()).toBe(1);
  });

  it('PUT takes a duplicate-free set and rejects bad bodies', async () => {
    const id = await linkWithCopy();
    const h = await highlight(id, P1);
    const bad = [
      {},
      body([]),
      body(['nope']),
      body([h, h]),
      { ...body([h]), showNotes: 'yes' },
      { ...body([h]), extra: 1 },
    ];
    for (const payload of bad) {
      const res = await a.put(share(id)).send(payload);
      expect(res.status, JSON.stringify(payload)).toBe(400);
    }
    const empty = await a.put(share(id)).send(body([])).expect(400);
    expect(JSON.stringify((empty.body as ApiError).message)).toContain(
      LINK_SHARE_ERROR_MESSAGE.NoHighlights,
    );
    expect(await t.db.prisma.linkShare.count()).toBe(0);
  });

  it("404 for a foreign highlight, a foreign link, a received copy and another link's highlight", async () => {
    const mine = await linkWithCopy();
    const theirs = await linkWithCopy(users.intruder.userId);
    const mineHighlight = await highlight(mine, P1);
    const theirHighlight = await highlight(theirs, P1, b);
    const other = await linkWithCopy();
    const otherHighlight = await highlight(other, P1);
    const receivedId = await received(users.owner.userId, mine);

    const foreignHighlight = await a.put(share(mine)).send(body([mineHighlight, theirHighlight]));
    expect(foreignHighlight.status).toBe(404);
    expect(message(foreignHighlight)).toBe(HIGHLIGHT_ERROR_MESSAGE.NotFound);

    const foreignLink = await a.put(share(theirs)).send(body([theirHighlight]));
    expect(foreignLink.status).toBe(404);
    expect(message(foreignLink)).toBe(LINK_ERROR_MESSAGE.NotFound);

    const receivedPick = await a.put(share(mine)).send(body([mineHighlight, receivedId]));
    expect(receivedPick.status).toBe(404);
    expect(message(receivedPick)).toBe(HIGHLIGHT_ERROR_MESSAGE.NotFound);

    const otherLinkPick = await a.put(share(mine)).send(body([otherHighlight]));
    expect(otherLinkPick.status).toBe(404);

    expect((await a.put(share(mine)).send(body([randomUuidV7()]))).status).toBe(404);
    expect(await t.db.prisma.linkShare.count()).toBe(0);
  });

  it('a trashed link cannot be shared or read, but its share can be stopped', async () => {
    const id = await linkWithCopy();
    const h = await highlight(id, P1);
    await a
      .put(share(id))
      .send(body([h]))
      .expect(200);
    await t.db.prisma.link.update({ where: { id }, data: { deletedAt: new Date() } });
    expect((await a.get(share(id))).status).toBe(404);
    expect((await a.put(share(id)).send(body([h]))).status).toBe(404);
    await a.delete(share(id)).expect(204);
    expect(await t.db.prisma.linkShare.count()).toBe(0);
  });

  it('DELETE stops sharing for good: idempotent, a new share has a new token', async () => {
    const id = await linkWithCopy();
    const h = await highlight(id, P1);
    const first = (
      await a
        .put(share(id))
        .send(body([h]))
        .expect(200)
    ).body as LinkShareResponse;
    await a.delete(share(id)).expect(204);
    await a.delete(share(id)).expect(204);
    expect((await a.get(share(id)).expect(200)).body).toMatchObject({ enabled: false });
    expect(await t.db.prisma.linkShareHighlight.count()).toBe(0);
    const again = (
      await a
        .put(share(id))
        .send(body([h]))
        .expect(200)
    ).body as LinkShareResponse;
    expect(again.token).not.toBe(first.token);
  });

  it('removing a highlight takes it off the share at once', async () => {
    const id = await linkWithCopy();
    const h1 = await highlight(id, P1);
    const h2 = await highlight(id, P2);
    await a
      .put(share(id))
      .send(body([h1, h2]))
      .expect(200);
    await a.delete(`/api/highlights/${h1}`).expect(204);
    expect(((await a.get(share(id)).expect(200)).body as LinkShareResponse).highlightIds).toEqual([
      h2,
    ]);
  });

  it('demo users cannot share', async () => {
    const demo = await signInDemo(t.app, t.baseUrl);
    const agent = asUser(t.app, demo);
    const id = await seedLink(t.db.prisma, demo.userId);
    const res = await agent.put(share(id)).send(body([randomUuidV7()]));
    expect(res.status).toBe(403);
    expect(message(res)).toBe(LINK_SHARE_ERROR_MESSAGE.DemoUser);
  });

  it(`allows at most ${LINK_SHARE_LIMIT.PerUserMax} shares per user`, async () => {
    const first = await linkWithCopy();
    const firstHighlight = await highlight(first, P1);
    await a
      .put(share(first))
      .send(body([firstHighlight]))
      .expect(200);
    await seedShares(LINK_SHARE_LIMIT.PerUserMax - 1);
    const extra = await linkWithCopy();
    const extraHighlight = await highlight(extra, P1);
    const res = await a.put(share(extra)).send(body([extraHighlight]));
    expect(res.status).toBe(409);
    expect(message(res)).toBe(LINK_SHARE_ERROR_MESSAGE.LimitReached);
    // Changing an existing share is still fine at the cap.
    await a
      .put(share(first))
      .send(body([firstHighlight], { showNotes: false }))
      .expect(200);
    // Another user is not affected.
    const other = await linkWithCopy(users.intruder.userId);
    const otherHighlight = await highlight(other, P1, b);
    await b
      .put(share(other))
      .send(body([otherHighlight]))
      .expect(200);
  });

  it('parallel first writes on one link end in one share with one token', async () => {
    const id = await linkWithCopy();
    const h = await highlight(id, P1);
    const results = await Promise.all([
      a.put(share(id)).send(body([h])),
      a.put(share(id)).send(body([h], { showNotes: false })),
      a.put(share(id)).send(body([h])),
    ]);
    for (const res of results) expect(res.status).toBe(200);
    expect(new Set(results.map((res) => (res.body as LinkShareResponse).token)).size).toBe(1);
    expect(await t.db.prisma.linkShare.count()).toBe(1);
    expect(await t.db.prisma.linkShareHighlight.count()).toBe(1);
  });

  it('parallel first writes at the cap create exactly the last share', async () => {
    await seedShares(LINK_SHARE_LIMIT.PerUserMax - 1);
    const targets = await Promise.all(
      [0, 1, 2].map(async () => {
        const linkId = await linkWithCopy();
        return { linkId, highlightId: await highlight(linkId, P1) };
      }),
    );
    const results = await Promise.all(
      targets.map((target) => a.put(share(target.linkId)).send(body([target.highlightId]))),
    );
    expect(results.map((res) => res.status).sort()).toEqual([200, 409, 409]);
    expect(await t.db.prisma.linkShare.count({ where: { userId: users.owner.userId } })).toBe(
      LINK_SHARE_LIMIT.PerUserMax,
    );
  });

  it('answers 429 after RATE_LIMIT.LinkShareWrite writes', async () => {
    const id = await linkWithCopy();
    const h = await highlight(id, P1);
    for (let n = 0; n < RATE_LIMIT.LinkShareWrite.limit; n++) {
      await a
        .put(share(id))
        .send(body([h]))
        .expect(200);
    }
    await a
      .put(share(id))
      .send(body([h]))
      .expect(429);
    // Each write route has its own bucket.
    for (let n = 0; n < RATE_LIMIT.LinkShareWrite.limit; n++) {
      await a.delete(share(id)).expect(204);
    }
    await a.delete(share(id)).expect(429);
  });

  it('answers 400 for a malformed link id', async () => {
    await a.get('/api/links/nope/share').expect(400);
  });
});
