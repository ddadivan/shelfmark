import {
  LINK_SHARE_ERROR_MESSAGE,
  type Highlight,
  type LinkShareResponse,
  type PublicHighlightsResponse,
} from '@shelfmark/contracts';
import { createAuthTestApp } from '../../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../../test-utils/isolation/create-isolation-users';
import { randomUuidV7 } from '../../../test-utils/isolation/random-uuid-v7';
import { anonymous, asUser } from '../../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../../test-utils/reset-rate-limits';
import { copyOf, rangeOf, seedLinkWithCopy } from '../../../test-utils/seed-link-with-copy';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';

const P1 = 'Good bread needs time more than it needs skill.';
const P2 = 'Start with a simple dough: flour, water, salt and a little yeast.';
const P3 = 'Put the covered bowl in the fridge and forget about it until morning.';
const ARTICLE = copyOf([P1, P2, P3], 7);
const SEEN_URL = 'https://bread.example/guide?x=1';

describe('link shares: public routes', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;
  let guest: TestAgent;
  let linkId: string;
  let ids: { first: string; second: string; unpicked: string };
  let token: string;

  beforeAll(async () => {
    t = await createAuthTestApp();
  });

  beforeEach(async () => {
    resetRateLimits(t.app);
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
    guest = anonymous(t.app);
    await t.db.prisma.user.update({
      where: { id: users.owner.userId },
      data: { name: 'Dmytro Secret-Surname' },
    });
    linkId = await seedLinkWithCopy(t.db.prisma, users.owner.userId, ARTICLE, {
      title: 'The bread guide',
      url: SEEN_URL,
      note: 'PRIVATE LINK NOTE',
      tags: ['private-tag'],
      folderId: (
        await t.db.prisma.folder.create({
          data: { userId: users.owner.userId, name: 'Private folder' },
        })
      ).id,
    });
    // Picked out of order: the page shows reading order.
    ids = {
      second: await highlight(P2, 'note on the second'),
      first: await highlight(P1, 'note on the first'),
      unpicked: await highlight(P3, 'note on the third'),
    };
    token = await putShare([ids.second, ids.first]);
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
    highlightIds: string[],
    flags: { showNotes?: boolean; showName?: boolean; showDigest?: boolean } = {},
  ): Promise<string> {
    const res = await a
      .put(`/api/links/${linkId}/share`)
      .send({ highlightIds, showNotes: true, showName: true, showDigest: false, ...flags })
      .expect(200);
    const { token: value } = res.body as LinkShareResponse;
    if (value === null) throw new Error('no token');
    return value;
  }

  const page = (value = token) => guest.get(`/api/public/highlights/${value}`);
  const open = async (value = token): Promise<PublicHighlightsResponse> =>
    (await page(value).expect(200)).body as PublicHighlightsResponse;

  const NOINDEX = 'noindex, nofollow';

  it('answers only the allow-list, in reading order', async () => {
    const res = await page().expect(200);
    const body = res.body as PublicHighlightsResponse;
    expect(Object.keys(body).sort()).toEqual(['digest', 'items', 'link', 'sharedBy', 'updatedAt']);
    expect(Object.keys(body.link).sort()).toEqual([
      'faviconPath',
      'host',
      'minutes',
      'title',
      'url',
    ]);
    expect(body.items.map((item) => Object.keys(item).sort())).toEqual([
      ['note', 'text'],
      ['note', 'text'],
    ]);
    expect(body).toMatchObject({
      sharedBy: 'Dmytro',
      link: {
        title: 'The bread guide',
        url: SEEN_URL,
        host: 'bread.example',
        minutes: 7,
        faviconPath: null,
      },
      items: [
        { text: P1, note: 'note on the first' },
        { text: P2, note: 'note on the second' },
      ],
      digest: null,
    });

    // Nothing else of the owner's library or account is anywhere in the answer.
    const text = JSON.stringify(res.body);
    const secrets = [
      linkId,
      users.owner.userId,
      users.intruder.userId,
      ids.first,
      ids.second,
      ids.unpicked,
      P3,
      'note on the third',
      'owner@example.com',
      'Secret-Surname',
      'PRIVATE LINK NOTE',
      'private-tag',
      'Private folder',
      token,
    ];
    for (const secret of secrets) expect(text, secret).not.toContain(secret);
  });

  it('shows the notes only while Show my notes is on, at once', async () => {
    await putShare([ids.first, ids.second], { showNotes: false });
    expect((await open()).items.map((item) => item.note)).toEqual([null, null]);
    await putShare([ids.first, ids.second], { showNotes: true });
    expect((await open()).items.map((item) => item.note)).toEqual([
      'note on the first',
      'note on the second',
    ]);
  });

  it('shows the first name only while Show my name is on, read live', async () => {
    await putShare([ids.first], { showName: false });
    expect((await open()).sharedBy).toBeNull();
    await putShare([ids.first], { showName: true });
    expect((await open()).sharedBy).toBe('Dmytro');
    await t.db.prisma.user.update({
      where: { id: users.owner.userId },
      data: { name: 'Anna Lee' },
    });
    expect((await open()).sharedBy).toBe('Anna');
    // An e-mail address as display name is never published.
    await t.db.prisma.user.update({
      where: { id: users.owner.userId },
      data: { name: 'anna@example.com' },
    });
    expect((await open()).sharedBy).toBeNull();
  });

  describe('digest', () => {
    const digest = async (): Promise<void> => {
      await t.db.prisma.linkDigest.create({
        data: {
          linkId,
          userId: users.owner.userId,
          kind: 'key-points',
          goal: 'Bake a loaf',
          points: ['Time beats skill', 'Keep it simple'],
          quoteIds: [ids.first],
          source: 'user',
        },
      });
    };

    it('is null while Show my digest is off, even when one exists', async () => {
      await digest();
      expect((await open()).digest).toBeNull();
    });

    it('is kind, goal and points only while on and one exists', async () => {
      await putShare([ids.first], { showDigest: true });
      expect((await open()).digest).toBeNull();
      await digest();
      const body = await open();
      expect(body.digest).toEqual({
        kind: 'key-points',
        goal: 'Bake a loaf',
        points: ['Time beats skill', 'Keep it simple'],
      });
      expect(JSON.stringify(body)).not.toContain(ids.first);
      await putShare([ids.first], { showDigest: false });
      expect((await open()).digest).toBeNull();
    });
  });

  it('has no minutes without a copy', async () => {
    await t.db.prisma.linkReaderArticle.update({
      where: { linkId },
      data: { failed: true, article: undefined },
    });
    expect((await open()).link.minutes).toBeNull();
  });

  describe('headers', () => {
    it('are noindex and no-store on 200 and on every 404', async () => {
      const ok = await page().expect(200);
      expect(ok.headers['x-robots-tag']).toBe(NOINDEX);
      expect(ok.headers['cache-control']).toBe('no-store');
      for (const value of [token.slice(0, 10), 'x'.repeat(22), `${token}!`]) {
        const res = await guest.get(`/api/public/highlights/${value}`);
        expect(res.status, value).toBe(404);
        expect(res.headers['x-robots-tag']).toBe(NOINDEX);
        expect(res.headers['cache-control']).toBe('no-store');
      }
    });

    it('are rate limited per client', async () => {
      for (let n = 0; n < RATE_LIMIT.PublicHighlights.limit; n++) await page().expect(200);
      const res = await page().expect(429);
      expect(res.headers['x-robots-tag']).toBe(NOINDEX);
      expect(res.headers['cache-control']).toBe('no-store');
    });
  });

  describe('every miss is the same 404', () => {
    const shape = (res: { status: number; body: unknown }): unknown => {
      const { statusCode, error, message } = res.body as Record<string, unknown>;
      return { status: res.status, statusCode, error, message };
    };

    it('malformed, unknown, revoked, trashed and emptied shares', async () => {
      const unknown = await guest.get('/api/public/highlights/AAAAAAAAAAAAAAAAAAAAAA');
      expect(unknown.status).toBe(404);
      expect((unknown.body as { message: string }).message).toBe(LINK_SHARE_ERROR_MESSAGE.NotFound);
      const expected = shape(unknown);
      expect(shape(await guest.get('/api/public/highlights/short'))).toEqual(expected);

      // Trashed link: 404 now, live again when restored.
      await t.db.prisma.link.update({ where: { id: linkId }, data: { deletedAt: new Date() } });
      expect(shape(await page())).toEqual(expected);
      await t.db.prisma.link.update({ where: { id: linkId }, data: { deletedAt: null } });
      await open();

      // No live pick: both picked passages removed.
      await a.delete(`/api/highlights/${ids.first}`).expect(204);
      expect((await open()).items).toHaveLength(1);
      await a.delete(`/api/highlights/${ids.second}`).expect(204);
      expect(shape(await page())).toEqual(expected);

      // Revoked: 404 at once, and the token never comes back.
      await putShare([ids.unpicked]);
      await open();
      await a.delete(`/api/links/${linkId}/share`).expect(204);
      expect(shape(await page())).toEqual(expected);
      const fresh = await putShare([ids.unpicked]);
      expect(fresh).not.toBe(token);
      expect(shape(await page())).toEqual(expected);
    });

    it('a deleted account takes its shares with it', async () => {
      await t.db.prisma.user.delete({ where: { id: users.owner.userId } });
      expect((await page()).status).toBe(404);
    });
  });

  describe('favicon', () => {
    const favicon = (value = token) => guest.get(`/api/public/highlights/${value}/favicon`);

    it('is 404 with noindex while nothing was captured', async () => {
      const res = await favicon();
      expect(res.status).toBe(404);
      expect(res.headers['x-robots-tag']).toBe(NOINDEX);
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('carries the headers on a malformed token, an unknown sub-path and a 429 too', async () => {
      const malformed = await favicon('short');
      expect(malformed.status).toBe(404);
      expect(malformed.headers['x-robots-tag']).toBe(NOINDEX);
      expect(malformed.headers['cache-control']).toBe('no-store');
      const route = await guest.get(`/api/public/highlights/${token}/a/b`);
      expect(route.status).toBe(404);
      expect(route.headers['x-robots-tag']).toBe(NOINDEX);
      expect(route.headers['cache-control']).toBe('no-store');
      for (let n = 0; n < RATE_LIMIT.PublicHighlightsFavicon.limit; n++) await favicon();
      const limited = await favicon().expect(429);
      expect(limited.headers['x-robots-tag']).toBe(NOINDEX);
      expect(limited.headers['cache-control']).toBe('no-store');
    });

    it('is served for a live token, referenced by faviconPath, and stops at once', async () => {
      await t.db.prisma.linkImage.create({
        data: {
          userId: users.owner.userId,
          linkId,
          kind: 'favicon',
          contentType: 'image/webp',
          bytes: Buffer.from('webp-bytes'),
          width: 32,
          height: 32,
          sha256: 'c'.repeat(64),
        },
      });
      const body = await open();
      expect(body.link.faviconPath).toBe(`/api/public/highlights/${token}/favicon`);
      const res = await favicon();
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('image/webp');
      expect(res.headers['x-robots-tag']).toBe(NOINDEX);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['cache-control']).toBe('private, no-cache');
      expect(res.headers['etag']).toBe(`"${'c'.repeat(64)}"`);

      expect((await favicon('short')).status).toBe(404);
      expect((await favicon(randomUuidV7().replaceAll('-', '').slice(0, 22))).status).toBe(404);
      await a.delete(`/api/links/${linkId}/share`).expect(204);
      expect((await favicon()).status).toBe(404);
    });

    it('is rate limited on its own', async () => {
      for (let n = 0; n < RATE_LIMIT.PublicHighlightsFavicon.limit; n++) {
        await favicon().expect(404);
      }
      await favicon().expect(429);
    });
  });
});
