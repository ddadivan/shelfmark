import {
  HIGHLIGHT_ERROR_MESSAGE,
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  READER_ARTICLE_VERSION,
  READER_BLOCK_KIND,
  readerArticleText,
  type ApiError,
  type Highlight,
  type HighlightArticlesResponse,
  type HighlightListResponse,
  type HighlightRevisitResponse,
  type HighlightSummaryResponse,
  type LinkHighlightsResponse,
  type ReaderArticle,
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
import { seedLink } from '../../../test-utils/seed-link';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { newBlock } from '../extract/new-block';

const P1 = 'Good bread needs time more than it needs skill.';
const P2 = 'Start with a simple dough: flour, water, salt and a little yeast.';
const P3 = 'Put the covered bowl in the fridge and forget about it until morning.';
const DAY_MS = 86_400_000;

function paragraph(text: string) {
  return newBlock(READER_BLOCK_KIND.Paragraph, {
    text,
    spans: [{ text, href: null, code: false, emphasis: false, strong: false }],
  });
}

function copyOf(...texts: string[]): ReaderArticle {
  return {
    version: READER_ARTICLE_VERSION,
    title: 'Bread',
    author: null,
    publishedAt: null,
    minutes: 1,
    blocks: texts.map(paragraph),
  };
}

/** Offsets of `quote` in the canonical text of `article`. */
function rangeOf(
  article: ReaderArticle,
  quote: string,
): { startOffset: number; endOffset: number } {
  const start = readerArticleText(article).text.indexOf(quote);
  if (start === -1) throw new Error('quote not in the copy');
  return { startOffset: start, endOffset: start + quote.length };
}

describe('highlights', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;
  let b: TestAgent;
  const article = copyOf(P1, P2, P3);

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

  const linkOf = (userId: string, options: Parameters<typeof seedLink>[2] = {}) =>
    seedLink(t.db.prisma, userId, options);

  /** A link of `userId` with a stored copy. */
  async function linkWithCopy(
    userId = users.owner.userId,
    copy: ReaderArticle = article,
    options: Parameters<typeof seedLink>[2] = {},
  ): Promise<string> {
    const id = await linkOf(userId, options);
    await t.db.prisma.linkReaderArticle.create({
      data: {
        linkId: id,
        userId,
        article: JSON.parse(JSON.stringify(copy)),
        extractedAt: new Date(),
      },
    });
    return id;
  }

  const forLink = (id: string): string => `/api/links/${id}/highlights`;
  const one = (id: string): string => `/api/highlights/${id}`;
  const rangeBody = (quote: string, note?: string | null) => ({
    ...rangeOf(article, quote),
    text: quote,
    ...(note === undefined ? {} : { note }),
  });
  const create = async (
    id: string,
    quote: string,
    note?: string | null,
    agent: TestAgent = a,
  ): Promise<Highlight> =>
    (await agent.post(forLink(id)).send(rangeBody(quote, note)).expect(201)).body as Highlight;
  const message = (body: unknown): string => String((body as ApiError).message);
  const items = async (id: string, agent: TestAgent = a): Promise<Highlight[]> =>
    ((await agent.get(forLink(id)).expect(200)).body as LinkHighlightsResponse).items;

  /** Rows straight into the table (caps, received copies, ages). */
  async function insertRows(
    userId: string,
    linkId: string,
    count: number,
    extra: { origin?: string; createdAt?: Date; fromName?: string | null } = {},
  ): Promise<void> {
    const createdAt = extra.createdAt ?? new Date();
    await t.db.prisma.$executeRaw`
      INSERT INTO highlights (id, user_id, link_id, text, start_offset, end_offset, text_hash,
                              origin, from_name, created_at, updated_at)
      SELECT (substr(m, 1, 8) || '-' || substr(m, 9, 4) || '-7' || substr(m, 14, 3) || '-8' || substr(m, 18, 3) || '-' || substr(m, 21, 12))::uuid,
             ${userId}::uuid, ${linkId}::uuid, 'row ' || g,
             g * 10, g * 10 + 5, repeat('a', 64), ${extra.origin ?? 'own'},
             ${extra.fromName ?? null}, ${createdAt}, ${createdAt}
      FROM generate_series(1, ${count}::int) AS g, LATERAL (SELECT md5(random()::text || g::text) AS m) AS ids`;
  }

  it('is isolated per user (create, read, update, remove, list and the link reference)', async () => {
    let linkId = '';
    let highlightId = '';
    // The scenario id is the link; update and remove address the highlight of that link.
    const target = (id: string): string => (id === linkId ? highlightId : id);
    await expectIsolated(t.app, users, {
      create: async (owner) => {
        linkId = await linkWithCopy();
        highlightId = (await create(linkId, P1, 'mine', owner)).id;
        return linkId;
      },
      read: (agent, id) => agent.get(forLink(id)),
      update: (agent, id) => agent.patch(one(target(id))).send({ note: 'taken' }),
      remove: (agent, id) => agent.delete(one(target(id))),
      reference: (agent, id) => agent.post(forLink(id)).send(rangeBody(P2)),
      list: {
        request: (agent) => agent.get('/api/highlights'),
        ids: (body) => (body as HighlightListResponse).items.map((item) => item.linkId),
      },
    });
    // The intruder's write attempts changed nothing.
    expect(await t.db.prisma.highlight.count({ where: { linkId } })).toBe(1);
  });

  describe('create', () => {
    it('stores the passage with server-computed context and answers 201', async () => {
      const id = await linkWithCopy();
      const created = await create(id, 'simple dough', '  keep this  ');
      expect(created).toMatchObject({
        linkId: id,
        text: 'simple dough',
        note: 'keep this',
        origin: HIGHLIGHT_ORIGIN.Own,
        fromName: null,
        anchored: true,
        blockNumber: 2,
      });
      const canonical = readerArticleText(article);
      const row = await t.db.prisma.highlight.findUniqueOrThrow({ where: { id: created.id } });
      expect(row).toMatchObject({
        userId: users.owner.userId,
        textHash: canonical.hash,
        startOffset: created.startOffset,
        endOffset: created.endOffset,
      });
      expect(row.prefix).toBe(
        canonical.text.slice(
          Math.max(0, row.startOffset - HIGHLIGHT_LIMIT.ContextChars),
          row.startOffset,
        ),
      );
      expect(row.suffix).toBe(
        canonical.text.slice(row.endOffset, row.endOffset + HIGHLIGHT_LIMIT.ContextChars),
      );
    });

    it('accepts a passage across two blocks and numbers it by its first block', async () => {
      const id = await linkWithCopy();
      const startOffset = readerArticleText(article).text.indexOf('needs skill.');
      const text = `needs skill.\n${P2.slice(0, 5)}`;
      const created = (
        await a
          .post(forLink(id))
          .send({ startOffset, endOffset: startOffset + text.length, text })
          .expect(201)
      ).body as Highlight;
      expect(created).toMatchObject({ text, blockNumber: 1 });
    });

    it('stores a blank note as none', async () => {
      const id = await linkWithCopy();
      expect((await create(id, P1, '   ')).note).toBeNull();
    });

    it('is a 409 stale when the text is not what the copy holds at the offsets', async () => {
      const id = await linkWithCopy();
      const body = { ...rangeOf(article, P1), text: P1.toUpperCase() };
      const res = await a.post(forLink(id)).send(body).expect(409);
      expect(message(res.body)).toBe(HIGHLIGHT_ERROR_MESSAGE.Stale);
      const outside = { startOffset: 9_000, endOffset: 9_010, text: 'xxxxxxxxxx' };
      await a.post(forLink(id)).send(outside).expect(409);
    });

    it('is a 409 without a stored copy, with a failed copy or with a page that has none', async () => {
      const none = await linkOf(users.owner.userId);
      const res = await a.post(forLink(none)).send(rangeBody(P1)).expect(409);
      expect(message(res.body)).toBe(HIGHLIGHT_ERROR_MESSAGE.NoCopy);

      const failed = await linkOf(users.owner.userId);
      await t.db.prisma.linkReaderArticle.create({
        data: { linkId: failed, userId: users.owner.userId, failed: true, extractedAt: new Date() },
      });
      await a.post(forLink(failed)).send(rangeBody(P1)).expect(409);
      expect(await t.db.prisma.highlight.count()).toBe(0);
    });

    it('refuses an overlapping range but accepts an adjacent one', async () => {
      const id = await linkWithCopy();
      await create(id, 'simple dough');
      const overlap = await a.post(forLink(id)).send(rangeBody('dough: flour')).expect(409);
      expect(message(overlap.body)).toBe(HIGHLIGHT_ERROR_MESSAGE.Overlap);
      await a.post(forLink(id)).send(rangeBody('Start with a ')).expect(201);
      await a.post(forLink(id)).send(rangeBody(': flour')).expect(201);
      expect(await t.db.prisma.highlight.count({ where: { linkId: id } })).toBe(3);
    });

    it('lets two requests for the same passage race: exactly one wins', async () => {
      const id = await linkWithCopy();
      const send = () => a.post(forLink(id)).send(rangeBody('simple dough'));
      const statuses = (await Promise.all([send(), send(), send()])).map((res) => res.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(1);
      expect(statuses.filter((status) => status === 409)).toHaveLength(2);
    });

    it('rejects a whitespace-only passage with a 400', async () => {
      const id = await linkWithCopy();
      const startOffset = P1.length;
      await a
        .post(forLink(id))
        .send({ startOffset, endOffset: startOffset + 1, text: '\n' })
        .expect(400);
    });

    it('validates the body (unknown fields, limits, control characters)', async () => {
      const id = await linkWithCopy();
      const ok = rangeBody(P1);
      await a
        .post(forLink(id))
        .send({ ...ok, prefix: 'client sent' })
        .expect(400);
      await a
        .post(forLink(id))
        .send({ ...ok, startOffset: -1 })
        .expect(400);
      await a
        .post(forLink(id))
        .send({ ...ok, startOffset: 1.5 })
        .expect(400);
      await a
        .post(forLink(id))
        .send({ ...ok, text: '' })
        .expect(400);
      await a
        .post(forLink(id))
        .send({ ...ok, text: 'x'.repeat(HIGHLIGHT_LIMIT.TextMax + 1) })
        .expect(400);
      await a
        .post(forLink(id))
        .send({ ...ok, note: 'x'.repeat(HIGHLIGHT_LIMIT.NoteMax + 1) })
        .expect(400);
      await a
        .post(forLink(id))
        .send({ ...ok, note: 'bad\u0000note' })
        .expect(400);
      await a.post(forLink('not-a-uuid')).send(ok).expect(400);
      expect(await t.db.prisma.highlight.count()).toBe(0);
    });

    it('is a 404 for a trashed link', async () => {
      const id = await linkWithCopy();
      await t.db.prisma.link.update({ where: { id }, data: { deletedAt: new Date() } });
      await a.post(forLink(id)).send(rangeBody(P1)).expect(404);
      await a.get(forLink(id)).expect(404);
    });

    it('enforces the per-link cap', async () => {
      const id = await linkWithCopy();
      await insertRows(users.owner.userId, id, HIGHLIGHT_LIMIT.PerLinkMax);
      const res = await a.post(forLink(id)).send(rangeBody(P1)).expect(409);
      expect(message(res.body)).toBe(HIGHLIGHT_ERROR_MESSAGE.PerLink);
      // Another link of the same user still takes highlights.
      await create(await linkWithCopy(), P1);
    });

    it('enforces the per-user cap, for that user only', async () => {
      const filler = await linkOf(users.owner.userId);
      await insertRows(users.owner.userId, filler, HIGHLIGHT_LIMIT.PerUserMax);
      const id = await linkWithCopy();
      const res = await a.post(forLink(id)).send(rangeBody(P1)).expect(409);
      expect(message(res.body)).toBe(HIGHLIGHT_ERROR_MESSAGE.PerUser);
      await create(await linkWithCopy(users.intruder.userId), P1, undefined, b);
    }, 60_000);
  });

  describe('a link highlights', () => {
    it('lists in reading order with orphaned ones last and block numbers', async () => {
      const id = await linkWithCopy();
      const late = await create(id, 'forget about it');
      const early = await create(id, 'bread needs time');
      await t.db.prisma.highlight.create({
        data: {
          userId: users.owner.userId,
          linkId: id,
          text: 'gone passage',
          startOffset: 0,
          endOffset: 12,
          textHash: 'b'.repeat(64),
          anchored: false,
        },
      });
      const received = await t.db.prisma.highlight.create({
        data: {
          userId: users.owner.userId,
          linkId: id,
          text: 'Start with a simple dough',
          startOffset: rangeOf(article, 'Start with a simple dough').startOffset,
          endOffset: rangeOf(article, 'Start with a simple dough').endOffset,
          textHash: readerArticleText(article).hash,
          origin: HIGHLIGHT_ORIGIN.Received,
          fromName: 'Ana',
        },
      });
      const list = await items(id);
      expect(list.map((item) => item.text)).toEqual([
        'bread needs time',
        'Start with a simple dough',
        'forget about it',
        'gone passage',
      ]);
      expect(list[0]?.id).toBe(early.id);
      expect(list[1]).toMatchObject({ id: received.id, fromName: 'Ana', origin: 'received' });
      expect(list[2]).toMatchObject({ id: late.id, blockNumber: 3 });
      expect(list[3]).toMatchObject({ anchored: false, blockNumber: null });
    });

    it('is empty for a link without highlights and never shows another user’s', async () => {
      const id = await linkWithCopy();
      expect(await items(id)).toEqual([]);
      await create(id, P1);
      await b.get(forLink(id)).expect(404);
    });
  });

  describe('note and remove', () => {
    it('sets, trims and clears the note of an own highlight', async () => {
      const id = await linkWithCopy();
      const { id: hid } = await create(id, P1);
      const set = await a.patch(one(hid)).send({ note: '  why it matters ' }).expect(200);
      expect((set.body as Highlight).note).toBe('why it matters');
      expect(
        ((await a.patch(one(hid)).send({ note: '  ' }).expect(200)).body as Highlight).note,
      ).toBeNull();
      await a.patch(one(hid)).send({ note: 'again' }).expect(200);
      expect(
        ((await a.patch(one(hid)).send({ note: null }).expect(200)).body as Highlight).note,
      ).toBeNull();
    });

    it('validates the note and the id', async () => {
      const id = await linkWithCopy();
      const { id: hid } = await create(id, P1);
      await a.patch(one(hid)).send({}).expect(400);
      await a.patch(one(hid)).send({ note: 5 }).expect(400);
      await a
        .patch(one(hid))
        .send({ note: 'x'.repeat(HIGHLIGHT_LIMIT.NoteMax + 1) })
        .expect(400);
      await a.patch(one(hid)).send({ note: 'a\u0007b' }).expect(400);
      await a.patch(one(hid)).send({ note: 'ok', text: 'other' }).expect(400);
      await a.patch(one('nope')).send({ note: 'ok' }).expect(400);
    });

    it('answers 404 to a note edit on a received highlight, and Remove works on it', async () => {
      const id = await linkWithCopy();
      const row = await t.db.prisma.highlight.create({
        data: {
          userId: users.owner.userId,
          linkId: id,
          text: P1,
          note: 'sender note',
          startOffset: 0,
          endOffset: P1.length,
          textHash: readerArticleText(article).hash,
          origin: HIGHLIGHT_ORIGIN.Received,
          fromName: null,
        },
      });
      const res = await a.patch(one(row.id)).send({ note: 'mine now' }).expect(404);
      expect(message(res.body)).toBe(HIGHLIGHT_ERROR_MESSAGE.NotFound);
      expect((await t.db.prisma.highlight.findUniqueOrThrow({ where: { id: row.id } })).note).toBe(
        'sender note',
      );
      await a.delete(one(row.id)).expect(204);
      expect(await t.db.prisma.highlight.count()).toBe(0);
    });

    it('removes an own highlight once; a second remove is a 404', async () => {
      const id = await linkWithCopy();
      const { id: hid } = await create(id, P1);
      await a.delete(one(hid)).expect(204);
      await a.delete(one(hid)).expect(404);
      expect(await items(id)).toEqual([]);
    });

    it('goes away with the link', async () => {
      const id = await linkWithCopy();
      await create(id, P1);
      await t.db.prisma.link.delete({ where: { id } });
      expect(await t.db.prisma.highlight.count()).toBe(0);
    });
  });

  describe('GET /api/highlights', () => {
    const list = async (query = '', agent: TestAgent = a): Promise<HighlightListResponse> =>
      (await agent.get(`/api/highlights${query}`).expect(200)).body as HighlightListResponse;

    it('lists the session user’s highlights of live links, newest first, with the link', async () => {
      const first = await linkWithCopy(users.owner.userId, article, { title: 'First' });
      const second = await linkWithCopy(users.owner.userId, article, { title: 'Second' });
      const trashed = await linkWithCopy(users.owner.userId, article, { title: 'Gone' });
      const foreign = await linkWithCopy(users.intruder.userId);
      await create(first, P1);
      await create(second, P2);
      await create(trashed, P3);
      await create(foreign, P1, undefined, b);
      await t.db.prisma.link.update({ where: { id: trashed }, data: { deletedAt: new Date() } });

      const body = await list();
      expect(body.items.map((item) => item.link.title)).toEqual(['Second', 'First']);
      expect(body.items[0]).toMatchObject({
        text: P2,
        blockNumber: 2,
        link: { id: second, title: 'Second', host: 'example.test' },
      });
      expect(body.nextCursor).toBeNull();
      expect(JSON.stringify(body)).not.toContain(foreign);
    });

    it('pages with a keyset cursor, ties included, with no repeat and no gap', async () => {
      const id = await linkOf(users.owner.userId);
      await insertRows(users.owner.userId, id, 5);
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const query = `?limit=2${cursor === null ? '' : `&cursor=${cursor}`}`;
        const page: HighlightListResponse = await list(query);
        seen.push(...page.items.map((item) => item.id));
        cursor = page.nextCursor;
        pages += 1;
      } while (cursor !== null);
      expect(pages).toBe(3);
      expect(new Set(seen).size).toBe(5);
    });

    it('rejects a bad cursor, a cursor of the other sort and a bad limit', async () => {
      await a.get('/api/highlights?cursor=garbage').expect(400);
      const id = await linkOf(users.owner.userId);
      await insertRows(users.owner.userId, id, 3);
      const page = await list('?limit=1');
      await a.get(`/api/highlights?sort=article&cursor=${page.nextCursor}`).expect(400);
      await a.get('/api/highlights?limit=0').expect(400);
      await a.get(`/api/highlights?limit=${HIGHLIGHT_LIMIT.ListPageMax + 1}`).expect(400);
      await a.get('/api/highlights?sort=oldest').expect(400);
    });

    it('searches words in the passage and the note, case-insensitively, wildcards escaped', async () => {
      const id = await linkWithCopy();
      await create(id, 'simple dough', 'about 100% hydration');
      await create(id, 'forget about it', 'a_b note');
      await create(id, 'bread needs time');
      const found = async (q: string): Promise<string[]> =>
        (await list(`?q=${encodeURIComponent(q)}`)).items.map((item) => item.text);

      expect(await found('SIMPLE')).toEqual(['simple dough']);
      expect(await found('hydration')).toEqual(['simple dough']);
      expect(await found('bread time')).toEqual(['bread needs time']);
      expect(await found('100%')).toEqual(['simple dough']);
      expect(await found('%')).toEqual(['simple dough']);
      expect(await found('_')).toEqual(['forget about it']);
      expect(await found('a_b')).toEqual(['forget about it']);
      expect(await found('nothing like this')).toEqual([]);
      await a.get(`/api/highlights?q=${'x'.repeat(201)}`).expect(400);
    });

    it('never matches another user’s text', async () => {
      const mine = await linkWithCopy();
      await create(mine, P1);
      const body = await list('?q=bread', b);
      expect(body.items).toEqual([]);
    });

    const grouped = async (
      query: string,
      agent: TestAgent = a,
    ): Promise<HighlightArticlesResponse> =>
      (await agent.get(`/api/highlights?sort=article${query}`).expect(200))
        .body as HighlightArticlesResponse;
    const at = (day: number): Date => new Date(Date.UTC(2026, 0, day));

    it('groups by article, newest highlight first, with counts, two items and totals', async () => {
      const alpha = await linkOf(users.owner.userId, { title: 'Alpha' });
      const beta = await linkOf(users.owner.userId, { title: 'Beta' });
      const gamma = await linkOf(users.owner.userId, { title: 'Gamma' });
      const trashed = await linkOf(users.owner.userId, { title: 'Aaa trashed' });
      await insertRows(users.owner.userId, alpha, 3, { createdAt: at(1) });
      await insertRows(users.owner.userId, beta, 1, { createdAt: at(3) });
      await insertRows(users.owner.userId, gamma, 2, { createdAt: at(2) });
      await insertRows(users.owner.userId, trashed, 2, { createdAt: at(9) });
      await t.db.prisma.link.update({ where: { id: trashed }, data: { deletedAt: new Date() } });
      // A later highlight moves its article to the top.
      await insertRows(users.owner.userId, alpha, 1, { createdAt: at(4) });

      const first = await grouped('&limit=2');
      expect(first.groups.map((group) => group.link.title)).toEqual(['Alpha', 'Beta']);
      expect(first.groups.map((group) => group.count)).toEqual([4, 1]);
      expect(first.groups[0]?.items).toHaveLength(2);
      expect(first).toMatchObject({ total: 7, articles: 3 });
      expect(first.nextCursor).not.toBeNull();

      const second = await grouped(`&limit=2&cursor=${first.nextCursor}`);
      expect(second.groups.map((group) => group.link.title)).toEqual(['Gamma']);
      expect(second.nextCursor).toBeNull();

      const filtered = await grouped('&q=row%201');
      expect(filtered.groups.map((group) => group.link.title)).toEqual(['Alpha', 'Beta', 'Gamma']);
      expect(filtered.total).toBe(4);
      expect(filtered.groups.map((group) => group.items.length)).toEqual([2, 1, 1]);

      const foreign = await grouped('', b);
      expect(foreign).toEqual({ groups: [], nextCursor: null, total: 0, articles: 0 });
    });

    it('breaks ties by link id and pages without repeat or gap', async () => {
      const ids = [
        await linkOf(users.owner.userId, { title: 'Zed' }),
        await linkOf(users.owner.userId, { title: 'Yan' }),
        await linkOf(users.owner.userId, { title: 'Xi' }),
        await linkOf(users.owner.userId, { title: 'Old' }),
      ];
      for (const id of ids.slice(0, 3))
        await insertRows(users.owner.userId, id, 1, { createdAt: at(5) });
      await insertRows(users.owner.userId, ids[3] ?? '', 1, { createdAt: at(2) });
      const expected = [...ids.slice(0, 3)].sort().concat(ids[3] ?? '');
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const page: HighlightArticlesResponse = await grouped(
          `&limit=1${cursor === null ? '' : `&cursor=${cursor}`}`,
        );
        seen.push(...page.groups.map((group) => group.link.id));
        cursor = page.nextCursor;
        pages += 1;
      } while (cursor !== null);
      expect(pages).toBe(4);
      expect(seen).toEqual(expected);
    });

    it('orders by the newest matching highlight when searching, across a cursor', async () => {
      const first = await linkOf(users.owner.userId, { title: 'First' });
      const second = await linkOf(users.owner.userId, { title: 'Second' });
      // First: the newest row does not match "row 1", an older one does.
      await insertRows(users.owner.userId, first, 2, { createdAt: at(1) });
      await t.db.prisma.$executeRaw`
        UPDATE highlights SET text = 'other', created_at = ${at(8)}
        WHERE link_id = ${first}::uuid AND text = 'row 2'`;
      await insertRows(users.owner.userId, second, 1, { createdAt: at(5) });

      const unfiltered = await grouped('&limit=1');
      expect(unfiltered.groups.map((group) => group.link.title)).toEqual(['First']);
      const page = await grouped('&q=row%201&limit=1');
      expect(page.groups.map((group) => group.link.title)).toEqual(['Second']);
      const next = await grouped(`&q=row%201&limit=1&cursor=${page.nextCursor}`);
      expect(next.groups.map((group) => group.link.title)).toEqual(['First']);
      expect(next.nextCursor).toBeNull();
    });

    it('rejects an old title cursor and a cursor of the other sort with a 400', async () => {
      const id = await linkOf(users.owner.userId);
      const old = Buffer.from(
        JSON.stringify({ v: 1, s: 'article', k: 'alpha', id }),
        'utf8',
      ).toString('base64url');
      await a.get(`/api/highlights?sort=article&cursor=${old}`).expect(400);
    });
  });

  describe('GET /api/highlights/summary', () => {
    it('counts the highlights and the articles of live links only', async () => {
      const one1 = await linkOf(users.owner.userId);
      const two = await linkOf(users.owner.userId);
      const trashed = await linkOf(users.owner.userId);
      const foreign = await linkOf(users.intruder.userId);
      await insertRows(users.owner.userId, one1, 4);
      await insertRows(users.owner.userId, two, 2);
      await insertRows(users.owner.userId, trashed, 3);
      await insertRows(users.intruder.userId, foreign, 7);
      await t.db.prisma.link.update({ where: { id: trashed }, data: { deletedAt: new Date() } });
      const mine = (await a.get('/api/highlights/summary').expect(200))
        .body as HighlightSummaryResponse;
      expect(mine).toEqual({ highlights: 6, articles: 2 });
      expect((await b.get('/api/highlights/summary').expect(200)).body).toEqual({
        highlights: 7,
        articles: 1,
      });
    });

    it('is zero for a new account', async () => {
      expect((await a.get('/api/highlights/summary').expect(200)).body).toEqual({
        highlights: 0,
        articles: 0,
      });
    });
  });

  describe('GET /api/highlights/revisit', () => {
    const old = new Date(Date.now() - (HIGHLIGHT_LIMIT.RevisitMinAgeDays + 5) * DAY_MS);
    const revisit = async (query = '', agent: TestAgent = a): Promise<HighlightRevisitResponse> =>
      (await agent.get(`/api/highlights/revisit${query}`).expect(200))
        .body as HighlightRevisitResponse;

    it('picks three old own highlights of live links', async () => {
      const live = await linkOf(users.owner.userId);
      const dead = await linkOf(users.owner.userId);
      await insertRows(users.owner.userId, live, 6, { createdAt: old });
      await insertRows(users.owner.userId, live, 2, { createdAt: new Date() });
      await insertRows(users.owner.userId, live, 2, { createdAt: old, origin: 'received' });
      await insertRows(users.owner.userId, dead, 3, { createdAt: old });
      await t.db.prisma.link.update({ where: { id: dead }, data: { deletedAt: new Date() } });
      const body = await revisit();
      expect(body.items).toHaveLength(HIGHLIGHT_LIMIT.RevisitCount);
      for (const item of body.items) {
        expect(item).toMatchObject({ origin: 'own', link: { id: live } });
        expect(Date.parse(item.createdAt)).toBeLessThan(Date.now() - 30 * DAY_MS);
      }
    });

    it('leaves out the excluded ids (comma list and repeated parameter)', async () => {
      const live = await linkOf(users.owner.userId);
      await insertRows(users.owner.userId, live, 5, { createdAt: old });
      const first = (await revisit()).items.map((item) => item.id);
      const second = (await revisit(`?exclude=${first.join(',')}`)).items.map((item) => item.id);
      expect(second).toHaveLength(2);
      expect(second.some((id) => first.includes(id))).toBe(false);
      const repeated = first.map((id) => `exclude=${id}`).join('&');
      expect(await revisit(`?${repeated}`)).toEqual({ items: expect.any(Array) });
      expect((await revisit(`?${repeated}`)).items).toHaveLength(2);
      expect((await revisit(`?exclude=${[...first, ...second].join(',')}`)).items).toEqual([]);
    });

    it('is empty without old highlights, never shows another user’s, and validates exclude', async () => {
      const mine = await linkOf(users.owner.userId);
      await insertRows(users.owner.userId, mine, 3, { createdAt: new Date() });
      expect(await revisit()).toEqual({ items: [] });
      const theirs = await linkOf(users.intruder.userId);
      await insertRows(users.intruder.userId, theirs, 3, { createdAt: old });
      expect(await revisit()).toEqual({ items: [] });
      const ids = (count: number): string =>
        Array.from({ length: count }, () => randomUuidV7()).join(',');
      await a
        .get(`/api/highlights/revisit?exclude=${ids(HIGHLIGHT_LIMIT.RevisitExcludeMax)}`)
        .expect(200);
      await a
        .get(`/api/highlights/revisit?exclude=${ids(HIGHLIGHT_LIMIT.RevisitExcludeMax + 1)}`)
        .expect(400);
      await a.get('/api/highlights/revisit?exclude=nope').expect(400);
      await a.get(`/api/highlights/revisit?exclude=${randomUuidV7()},bad`).expect(400);
    });
  });

  describe('rate limits', () => {
    it('limits reads to the HighlightRead preset', async () => {
      for (let n = 0; n < RATE_LIMIT.HighlightRead.limit; n++) {
        await a.get('/api/highlights/summary').expect(200);
      }
      await a.get('/api/highlights/summary').expect(429);
    });

    it('limits writes to the HighlightWrite preset', async () => {
      for (let n = 0; n < RATE_LIMIT.HighlightWrite.limit; n++) {
        await a.delete(one(randomUuidV7())).expect(404);
      }
      await a.delete(one(randomUuidV7())).expect(429);
    });
  });
});
