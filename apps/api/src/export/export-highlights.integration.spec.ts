import {
  DIGEST_KIND,
  DIGEST_SOURCE,
  HIGHLIGHT_ORIGIN,
  type ExportDocument,
} from '@shelfmark/contracts';
import { createAuthTestApp } from '../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../test-utils/isolation/create-isolation-users';
import { asUser } from '../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../test-utils/models/isolation-users.interface';
import { resetRateLimits } from '../../test-utils/reset-rate-limits';
import { seedLink } from '../../test-utils/seed-link';

const HASH = 'c'.repeat(64);

describe('GET /api/export: highlights and digest', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;

  beforeAll(async () => {
    t = await createAuthTestApp();
  });

  beforeEach(async () => {
    users = await createIsolationUsers(t);
    resetRateLimits(t.app);
  });

  afterEach(async () => {
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  const exportOf = async (user: IsolationUsers['owner']): Promise<ExportDocument> => {
    resetRateLimits(t.app);
    return (await asUser(t.app, user).get('/api/export?format=json').expect(200))
      .body as ExportDocument;
  };
  const add = (
    userId: string,
    linkId: string,
    text: string,
    startOffset: number,
    extra: { anchored?: boolean; note?: string; origin?: string; fromName?: string } = {},
  ) =>
    t.db.prisma.highlight.create({
      data: {
        userId,
        linkId,
        text,
        startOffset,
        endOffset: startOffset + text.length,
        textHash: HASH,
        anchored: extra.anchored ?? true,
        note: extra.note ?? null,
        origin: extra.origin ?? HIGHLIGHT_ORIGIN.Own,
        fromName: extra.fromName ?? null,
      },
    });

  it('exports the highlights of each link in reading order, orphaned last, and its digest', async () => {
    const { userId } = users.owner;
    const withMarks = await seedLink(t.db.prisma, userId, { title: 'Marked' });
    const plain = await seedLink(t.db.prisma, userId, { title: 'Plain' });
    await add(userId, withMarks, 'second', 50, { note: 'my note' });
    await add(userId, withMarks, 'first', 5);
    await add(userId, withMarks, 'lost', 0, { anchored: false });
    await add(userId, withMarks, 'from a friend', 80, {
      origin: HIGHLIGHT_ORIGIN.Received,
      fromName: 'Ana',
    });
    await t.db.prisma.linkDigest.create({
      data: {
        linkId: withMarks,
        userId,
        kind: DIGEST_KIND.KeyPoints,
        goal: 'Learn it',
        points: ['one', 'two'],
        source: DIGEST_SOURCE.User,
      },
    });

    const doc = await exportOf(users.owner);
    const marked = doc.links.find((link) => link.title === 'Marked');
    expect(marked?.highlights.map((item) => item.text)).toEqual([
      'first',
      'second',
      'from a friend',
      'lost',
    ]);
    expect(marked?.highlights[1]).toEqual({
      text: 'second',
      note: 'my note',
      origin: 'own',
      fromName: null,
      anchored: true,
      createdAt: expect.any(String),
    });
    expect(marked?.highlights[2]).toMatchObject({ origin: 'received', fromName: 'Ana' });
    expect(marked?.highlights[3]).toMatchObject({ anchored: false });
    expect(marked?.digest).toEqual({
      kind: DIGEST_KIND.KeyPoints,
      goal: 'Learn it',
      points: ['one', 'two'],
      updatedAt: expect.any(String),
    });
    const unmarked = doc.links.find((link) => link.title === 'Plain');
    expect(unmarked).toMatchObject({ highlights: [], digest: null });
    expect(plain).toBeTruthy();
  });

  it('never contains another user’s highlights or digests', async () => {
    const mine = await seedLink(t.db.prisma, users.owner.userId, { title: 'Mine' });
    const theirs = await seedLink(t.db.prisma, users.intruder.userId, { title: 'Theirs' });
    await add(users.intruder.userId, theirs, 'secret passage', 3, { note: 'secret note' });
    await t.db.prisma.linkDigest.create({
      data: {
        linkId: theirs,
        userId: users.intruder.userId,
        kind: DIGEST_KIND.Summary,
        goal: 'secret goal',
        points: ['secret point'],
        source: DIGEST_SOURCE.User,
      },
    });
    const text = JSON.stringify(await exportOf(users.owner));
    expect(text).not.toContain('secret');
    expect((await exportOf(users.owner)).links.map((link) => link.title)).toEqual(['Mine']);
    expect(mine).toBeTruthy();
  });

  it('leaves the highlights of trashed links out with the link', async () => {
    const id = await seedLink(t.db.prisma, users.owner.userId, { title: 'Gone' });
    await add(users.owner.userId, id, 'x passage', 1);
    await t.db.prisma.link.update({ where: { id }, data: { deletedAt: new Date() } });
    expect((await exportOf(users.owner)).links).toEqual([]);
  });
});
