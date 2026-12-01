import {
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  type LinkResponse,
  type ListLinksResponse,
} from '@shelfmark/contracts';
import { createAuthTestApp } from '../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../test-utils/isolation/create-isolation-users';
import { asUser } from '../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../test-utils/models/test-agent.interface';
import { seedLink } from '../../test-utils/seed-link';
import { PrismaService } from '../prisma/prisma.service';

const BASE = '/api/links';
const HASH = 'd'.repeat(64);

describe('links API: highlight summary and hasHighlights', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;
  let b: TestAgent;

  beforeAll(async () => {
    t = await createAuthTestApp();
  });

  beforeEach(async () => {
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
    b = asUser(t.app, users.intruder);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  const mark = (
    userId: string,
    linkId: string,
    text: string,
    startOffset: number,
    extra: { anchored?: boolean; origin?: string; fromName?: string } = {},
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
        origin: extra.origin ?? HIGHLIGHT_ORIGIN.Own,
        fromName: extra.fromName ?? null,
      },
    });

  const list = async (agent: TestAgent, query = ''): Promise<ListLinksResponse> =>
    (await agent.get(`${BASE}${query}`).expect(200)).body as ListLinksResponse;

  it('counts own and received highlights and shows the first in reading order, orphaned after', async () => {
    const { userId } = users.owner;
    const id = await seedLink(t.db.prisma, userId, { title: 'Marked' });
    await seedLink(t.db.prisma, userId, { title: 'Plain' });
    await mark(userId, id, 'orphan', 1, { anchored: false });
    await mark(userId, id, 'second', 50);
    await mark(userId, id, 'first', 5);
    await mark(userId, id, 'shared', 90, { origin: HIGHLIGHT_ORIGIN.Received, fromName: 'Ana' });

    const items = (await list(a)).items;
    const marked = items.find((item) => item.title === 'Marked');
    expect(marked?.highlights).toEqual({ count: 4, first: 'first' });
    expect(items.find((item) => item.title === 'Plain')?.highlights).toBeNull();

    const one = (await a.get(`${BASE}/${id}`).expect(200)).body as LinkResponse;
    expect(one.highlights).toEqual({ count: 4, first: 'first' });
  });

  it('shows an orphaned passage when it is the only one, cut to 300 characters', async () => {
    const { userId } = users.owner;
    const id = await seedLink(t.db.prisma, userId, { title: 'Long' });
    await mark(userId, id, 'x'.repeat(HIGHLIGHT_LIMIT.TextMax), 3, { anchored: false });
    const link = (await list(a)).items[0];
    expect(link?.highlights?.count).toBe(1);
    expect(link?.highlights?.first).toHaveLength(HIGHLIGHT_LIMIT.SummaryFirstMax);
  });

  it('filters with hasHighlights=true, false is no filter, and works with search', async () => {
    const { userId } = users.owner;
    const withMarks = await seedLink(t.db.prisma, userId, { title: 'alpha one' });
    await seedLink(t.db.prisma, userId, { title: 'alpha two' });
    await mark(userId, withMarks, 'p', 0);
    const only = await list(a, '?hasHighlights=true');
    expect(only.items.map((item) => item.title)).toEqual(['alpha one']);
    expect((await list(a, '?hasHighlights=false')).items).toHaveLength(2);
    expect((await list(a, '?hasHighlights=true&q=two')).items).toHaveLength(0);
    expect((await list(a, '?hasHighlights=true&q=alpha')).items).toHaveLength(1);
    await a.get(`${BASE}?hasHighlights=maybe`).expect(400);
  });

  it('never lets a foreign user highlights set the flag or the summary', async () => {
    const mine = await seedLink(t.db.prisma, users.owner.userId, { title: 'Mine' });
    const theirs = await seedLink(t.db.prisma, users.intruder.userId, { title: 'Theirs' });
    await mark(users.intruder.userId, theirs, 'secret passage', 0);

    expect((await list(a, '?hasHighlights=true')).items).toHaveLength(0);
    expect((await list(a)).items.map((item) => item.highlights)).toEqual([null]);
    await a.get(`${BASE}/${theirs}`).expect(404);
    expect((await list(b, '?hasHighlights=true')).items[0]?.highlights).toEqual({
      count: 1,
      first: 'secret passage',
    });
    expect((await a.get(`${BASE}/${mine}`).expect(200)).body).toMatchObject({ highlights: null });
  });

  it('loads the summaries of a page with one grouped query', async () => {
    const { userId } = users.owner;
    for (let index = 0; index < 5; index++) {
      const id = await seedLink(t.db.prisma, userId, { title: `Link ${index}` });
      await mark(userId, id, `passage ${index}`, 0);
      await mark(userId, id, `later ${index}`, 40);
    }
    const prisma = t.app.get(PrismaService);
    const spy = vi.spyOn(prisma, '$queryRaw');
    const page = await list(a);
    expect(page.items.every((item) => item.highlights?.count === 2)).toBe(true);
    const onHighlights = spy.mock.calls.filter(([sql]) =>
      (sql as unknown as readonly string[]).join('').includes('"highlights"'),
    );
    expect(onHighlights).toHaveLength(1);
  });

  it('keeps the summary on the updated and opened link', async () => {
    const id = await seedLink(t.db.prisma, users.owner.userId, { title: 'Edit me' });
    await mark(users.owner.userId, id, 'kept', 0);
    const updated = (await a.patch(`${BASE}/${id}`).send({ isFavorite: true }).expect(200))
      .body as LinkResponse;
    expect(updated.highlights).toEqual({ count: 1, first: 'kept' });
    const opened = (await a.post(`${BASE}/${id}/open`).expect(200)).body as LinkResponse;
    expect(opened.highlights).toEqual({ count: 1, first: 'kept' });
  });
});
