import type { ExportDocument } from '@shelfmark/contracts';
import { EXPORT_SCHEMA_VERSION } from '@shelfmark/contracts';
import { createAuthTestApp } from '../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../test-utils/isolation/create-isolation-users';
import { expectIsolated } from '../../test-utils/isolation/expect-isolated';
import type { AuthTestApp } from '../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../test-utils/models/isolation-users.interface';
import { anonymous, asUser } from '../../test-utils/isolation/test-agent';
import { resetRateLimits } from '../../test-utils/reset-rate-limits';

const SCRIPT = '<script>alert(1)</script>';

describe('GET /api/export', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;

  beforeAll(async () => {
    t = await createAuthTestApp();
    users = await createIsolationUsers(t);
  });

  afterAll(async () => {
    await t.close();
  });

  beforeEach(async () => {
    const { prisma } = t.db;
    await prisma.linkRule.deleteMany();
    await prisma.link.deleteMany();
    await prisma.folder.deleteMany();
    await prisma.tag.deleteMany();
    resetRateLimits(t.app);
  });

  // Most specs export several times; the strict export limit (5/min) is tested on its own below,
  // so these helpers start each request with fresh counters.
  const owner = () => {
    resetRateLimits(t.app);
    return asUser(t.app, users.owner);
  };
  const intruder = () => asUser(t.app, users.intruder);

  async function seed(userId: string) {
    const { prisma } = t.db;
    const work = await prisma.folder.create({ data: { userId, name: 'Work' } });
    const sub = await prisma.folder.create({
      data: { userId, name: 'Docs "x"', parentId: work.id },
    });
    const other = await prisma.folder.create({ data: { userId, name: 'Other' } });
    const tagA = await prisma.tag.create({ data: { userId, name: 'Alpha' } });
    const tagB = await prisma.tag.create({ data: { userId, name: 'beta' } });
    const mk = (data: {
      url: string;
      title: string;
      folderId?: string;
      note?: string;
      isFavorite?: boolean;
      savedVia?: string;
      tags?: string[];
    }) =>
      prisma.link.create({
        data: {
          userId,
          url: data.url,
          normalizedUrl: data.url,
          title: data.title,
          titleSortKey: data.title.toLowerCase(),
          note: data.note,
          isFavorite: data.isFavorite ?? false,
          folderId: data.folderId,
          savedVia: data.savedVia ?? null,
          tags: { create: (data.tags ?? []).map((tagId) => ({ tagId })) },
        },
      });
    await mk({ url: 'https://root.example/', title: 'Root', tags: [tagA.id, tagB.id] });
    await mk({
      url: 'https://work.example/a',
      title: 'Work A',
      folderId: work.id,
      isFavorite: true,
      note: 'line one',
      savedVia: 'Claude Desktop',
      tags: [tagA.id],
    });
    await mk({ url: 'https://sub.example/100%_done', title: 'Sub', folderId: sub.id });
    await mk({ url: 'https://other.example/', title: 'Other link', folderId: other.id });
    return { work, sub, other };
  }

  it('exports JSON with folders, tags, notes, favorite and dates, with the right headers', async () => {
    await seed(users.owner.userId);
    const res = await owner().get('/api/export?format=json').expect(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="shelfmark-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    const doc = res.body as ExportDocument;
    expect(doc.schemaVersion).toBe(EXPORT_SCHEMA_VERSION);
    expect(doc.folders.map((f) => f.path)).toEqual([['Other'], ['Work'], ['Work', 'Docs "x"']]);
    expect(doc.links).toHaveLength(4);
    const root = doc.links.find((l) => l.title === 'Root');
    expect(root).toMatchObject({ folderPath: null, tags: ['Alpha', 'beta'], note: null });
    const a = doc.links.find((l) => l.title === 'Work A');
    expect(a).toMatchObject({
      folderPath: ['Work'],
      isFavorite: true,
      note: 'line one',
      tags: ['Alpha'],
      savedVia: 'Claude Desktop',
      lastOpenedAt: null,
    });
    expect(Date.parse(a?.createdAt ?? '')).not.toBeNaN();
  });

  it('exports the domain rules in a full export only, sorted, with folder paths (#398)', async () => {
    const { prisma } = t.db;
    const userId = users.owner.userId;
    const { sub, other } = await seed(userId);
    await prisma.linkRule.createMany({
      data: [
        { userId, domain: 'youtube.com', folderId: sub.id, tagNames: ['video'] },
        { userId, domain: 'arxiv.org', tagNames: ['paper'] },
        { userId, domain: 'vimeo.com', folderId: other.id, tagNames: [] },
      ],
    });
    await prisma.linkRule.create({
      data: { userId: users.intruder.userId, domain: 'theirs.example', tagNames: ['x'] },
    });
    await prisma.folder.update({ where: { id: other.id }, data: { deletedAt: new Date() } });
    const doc = (await owner().get('/api/export?format=json').expect(200)).body as ExportDocument;
    expect(doc.rules).toEqual([
      { domain: 'arxiv.org', folderPath: null, tags: ['paper'], createdAt: expect.any(String) },
      { domain: 'vimeo.com', folderPath: null, tags: [], createdAt: expect.any(String) },
      {
        domain: 'youtube.com',
        folderPath: ['Work', 'Docs "x"'],
        tags: ['video'],
        createdAt: expect.any(String),
      },
    ]);
    const filtered = (await owner().get('/api/export?format=json&q=root').expect(200))
      .body as ExportDocument;
    expect(filtered.rules).toEqual([]);
    const scoped = (await owner().get(`/api/export?format=json&folderId=${sub.id}`).expect(200))
      .body as ExportDocument;
    expect(scoped.rules).toEqual([]);
  });

  it('exports an empty library as valid files', async () => {
    const json = await owner().get('/api/export?format=json').expect(200);
    expect(json.body).toMatchObject({ folders: [], links: [], rules: [] });
    const html = await owner().get('/api/export?format=html').expect(200);
    expect(html.text).toContain('<!DOCTYPE NETSCAPE-Bookmark-file-1>');
    expect(html.text).not.toContain('<A ');
  });

  it('exports the Netscape bookmarks HTML with nested folders', async () => {
    await seed(users.owner.userId);
    const res = await owner().get('/api/export?format=html').expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.headers['content-disposition']).toMatch(/filename="shelfmark-[\d-]+\.html"/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    const html = res.text;
    expect(html.startsWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>')).toBe(true);
    expect(html).toContain('<DT><H3');
    expect(html).toContain('>Work</H3>');
    expect(html).toContain('>Docs &quot;x&quot;</H3>');
    expect(html).toContain('TAGS="Alpha,beta"');
    expect(html).toContain('<DD>line one');
    expect(html.indexOf('Work A')).toBeLessThan(html.indexOf('Docs'));
    // Unsorted links come before folders, links nest inside their folder.
    expect(html.indexOf('>Root</A>')).toBeLessThan(html.indexOf('>Other</H3>'));
    expect(html.match(/<A /g)).toHaveLength(4);
  });

  it('escapes user content in the HTML', async () => {
    const { prisma } = t.db;
    const userId = users.owner.userId;
    const folder = await prisma.folder.create({ data: { userId, name: SCRIPT } });
    const tag = await prisma.tag.create({ data: { userId, name: '"><img>' } });
    const mk = (url: string, title: string, note?: string) =>
      prisma.link.create({
        data: {
          userId,
          url,
          normalizedUrl: url,
          title,
          titleSortKey: title.toLowerCase(),
          note,
          folderId: folder.id,
          tags: { create: [{ tagId: tag.id }] },
        },
      });
    await mk('https://ok.example/?a=1&b="2"', SCRIPT, `<b onclick='x'>${SCRIPT}</b>`);
    const html = (await owner().get('/api/export?format=html').expect(200)).text;
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img>');
    expect(html).not.toContain('<b onclick');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('HREF="https://ok.example/?a=1&amp;b=%222%22"');
    expect(html).toContain('TAGS="&quot;&gt;&lt;img&gt;"');
    // The database CHECK already refuses non-http(s) URLs; `safeHref` (unit tested) is the second layer.
    expect(html.match(/<A /g)).toHaveLength(1);
  });

  it('replaces commas inside tag names in the HTML TAGS attribute', async () => {
    const { prisma } = t.db;
    const userId = users.owner.userId;
    const tag = await prisma.tag.create({ data: { userId, name: 'a,b' } });
    await prisma.link.create({
      data: {
        userId,
        url: 'https://comma.example/',
        normalizedUrl: 'https://comma.example/',
        title: 'Comma',
        titleSortKey: 'comma',
        tags: { create: [{ tagId: tag.id }] },
      },
    });
    const html = (await owner().get('/api/export?format=html').expect(200)).text;
    expect(html).toContain('TAGS="a-b"');
  });

  it('filters by folder including its subfolders', async () => {
    const { work } = await seed(users.owner.userId);
    const doc = (await owner().get(`/api/export?format=json&folderId=${work.id}`).expect(200))
      .body as ExportDocument;
    expect(doc.links.map((l) => l.title).sort()).toEqual(['Sub', 'Work A']);
    expect(doc.folders.map((f) => f.path)).toEqual([['Work'], ['Work', 'Docs "x"']]);
    const html = (await owner().get(`/api/export?format=html&folderId=${work.id}`).expect(200))
      .text;
    expect(html).toContain('>Work</H3>');
    expect(html).not.toContain('Root');
    expect(html).not.toContain('>Other</H3>');
  });

  it('filters by tags (AND, case-insensitive) and prunes empty folders', async () => {
    await seed(users.owner.userId);
    const one = (await owner().get('/api/export?format=json&tag=alpha').expect(200))
      .body as ExportDocument;
    expect(one.links.map((l) => l.title).sort()).toEqual(['Root', 'Work A']);
    expect(one.folders.map((f) => f.path)).toEqual([['Work']]);
    const both = (await owner().get('/api/export?format=json&tag=ALPHA&tag=Beta').expect(200))
      .body as ExportDocument;
    expect(both.links.map((l) => l.title)).toEqual(['Root']);
    expect(both.folders).toEqual([]);
  });

  it('searches title, note and URL and treats wildcards literally', async () => {
    await seed(users.owner.userId);
    const titles = async (q: string): Promise<string[]> =>
      (
        (await owner().get('/api/export').query({ format: 'json', q }).expect(200))
          .body as ExportDocument
      ).links
        .map((l) => l.title)
        .sort();
    expect(await titles('WORK A')).toEqual(['Work A']);
    expect(await titles('line ONE')).toEqual(['Work A']);
    expect(await titles('other.example')).toEqual(['Other link']);
    expect(await titles('100%_done')).toEqual(['Sub']);
    expect(await titles('%')).toEqual(['Sub']);
    expect(await titles('_')).toEqual(['Sub']);
    expect(await titles('nothing-matches')).toEqual([]);
  });

  it('combines folder, tag and search filters', async () => {
    const { work } = await seed(users.owner.userId);
    const doc = (
      await owner().get(`/api/export?format=json&folderId=${work.id}&tag=alpha&q=work`).expect(200)
    ).body as ExportDocument;
    expect(doc.links.map((l) => l.title)).toEqual(['Work A']);
  });

  it('streams more links than one batch', async () => {
    const { prisma } = t.db;
    const userId = users.owner.userId;
    await prisma.link.createMany({
      data: Array.from({ length: 1100 }, (_, i) => ({
        userId,
        url: `https://bulk.example/${i}`,
        normalizedUrl: `https://bulk.example/${i}`,
        title: `Bulk ${i}`,
        titleSortKey: `bulk ${i}`,
      })),
    });
    const doc = (await owner().get('/api/export?format=json').expect(200)).body as ExportDocument;
    expect(new Set(doc.links.map((l) => l.url)).size).toBe(1100);
    const html = (await owner().get('/api/export?format=html').expect(200)).text;
    expect(html.match(/<A /g)).toHaveLength(1100);
  });

  it('exports every link exactly once across batches, mixed folders and unsorted', async () => {
    const { prisma } = t.db;
    const userId = users.owner.userId;
    const a = await prisma.folder.create({ data: { userId, name: 'A' } });
    const b = await prisma.folder.create({ data: { userId, name: 'B', parentId: a.id } });
    const homes = [null, a.id, b.id];
    await prisma.link.createMany({
      data: Array.from({ length: 1300 }, (_, i) => ({
        userId,
        url: `https://mixed.example/${i}`,
        normalizedUrl: `https://mixed.example/${i}`,
        title: `Mixed ${i}`,
        titleSortKey: `mixed ${i}`,
        folderId: homes[i % 3],
      })),
    });
    const expected = Array.from({ length: 1300 }, (_, i) => `https://mixed.example/${i}`);
    const doc = (await owner().get('/api/export?format=json').expect(200)).body as ExportDocument;
    expect(doc.links.map((l) => l.url).sort()).toEqual([...expected].sort());
    const html = (await owner().get('/api/export?format=html').expect(200)).text;
    const hrefs = [...html.matchAll(/HREF="([^"]+)"/g)].map((m) => m[1]);
    expect([...hrefs].sort()).toEqual([...expected].sort());
  });

  it('treats an empty tag value as no filter', async () => {
    await seed(users.owner.userId);
    await t.db.prisma.folder.create({ data: { userId: users.owner.userId, name: 'Empty' } });
    const doc = (await owner().get('/api/export?format=json&tag=').expect(200))
      .body as ExportDocument;
    expect(doc.links).toHaveLength(4);
    expect(doc.folders.map((f) => f.path)).toContainEqual(['Empty']);
  });

  it('exports CSV with a BOM, header, CRLF and one row per link', async () => {
    await seed(users.owner.userId);
    const res = await owner().get('/api/export?format=csv').expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv; charset=utf-8/);
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="shelfmark-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    const text = res.text;
    expect(text.startsWith('﻿url,title,folder,tags,note,favorite,kind,created_at\r\n')).toBe(true);
    const lines = text.slice(1).split('\r\n');
    expect(lines.pop()).toBe('');
    expect(lines).toHaveLength(5);
    expect(text).toContain('https://root.example/,Root,,Alpha;beta,,false,');
    expect(text).toContain('https://work.example/a,Work A,Work,Alpha,line one,true,');
    expect(text).toContain('Work / Docs ""x""');
  });

  it('guards CSV cells against formulas and quotes special characters', async () => {
    const { prisma } = t.db;
    await prisma.link.create({
      data: {
        userId: users.owner.userId,
        url: 'https://f.example/',
        normalizedUrl: 'https://f.example/',
        title: '=HYPERLINK("x")',
        titleSortKey: 'f',
        note: 'Привіт, світ\nline 2',
      },
    });
    const text = (await owner().get('/api/export?format=csv').expect(200)).text;
    expect(text).toContain(`"'=HYPERLINK(""x"")"`);
    expect(text).toContain('"Привіт, світ\nline 2"');
  });

  it('filters the CSV by scope and never includes another user data', async () => {
    const { work } = await seed(users.owner.userId);
    const scoped = (await owner().get(`/api/export?format=csv&folderId=${work.id}`).expect(200))
      .text;
    expect(scoped).toContain('Work A');
    expect(scoped).toContain('Sub');
    expect(scoped).not.toContain('Root');
    const foreign = (await intruder().get('/api/export?format=csv').expect(200)).text;
    expect(foreign).not.toContain('example');
    expect(foreign.slice(1)).toBe('url,title,folder,tags,note,favorite,kind,created_at\r\n');
    await anonymous(t.app).get('/api/export?format=csv').expect(401);
    await intruder().get(`/api/export?format=csv&folderId=${work.id}`).expect(404);
  });

  it('validates the query', async () => {
    await owner().get('/api/export').expect(400);
    await owner().get('/api/export?format=xml').expect(400);
    await owner().get('/api/export?format=json&folderId=nope').expect(400);
    await owner().get('/api/export?format=json&extra=1').expect(400);
    await owner().get('/api/export?format=json&tag=a&tag=b&tag=c&tag=d&tag=e&tag=f').expect(400);
    await owner()
      .get(`/api/export?format=json&q=${'x'.repeat(201)}`)
      .expect(400);
  });

  it('never exports another user data', async () => {
    await seed(users.owner.userId);
    const doc = (await intruder().get('/api/export?format=json').expect(200))
      .body as ExportDocument;
    expect(doc.links).toEqual([]);
    expect(doc.folders).toEqual([]);
    const html = (await intruder().get('/api/export?format=html').expect(200)).text;
    expect(html).not.toContain('example');
    expect(html).not.toContain('Work');
  });

  it('does not match tags of another user with the same name', async () => {
    const { prisma } = t.db;
    await seed(users.owner.userId);
    const tag = await prisma.tag.create({ data: { userId: users.intruder.userId, name: 'Alpha' } });
    await prisma.link.create({
      data: {
        userId: users.intruder.userId,
        url: 'https://mine.example/',
        normalizedUrl: 'https://mine.example/',
        title: 'Mine',
        titleSortKey: 'mine',
        tags: { create: [{ tagId: tag.id }] },
      },
    });
    const doc = (await intruder().get('/api/export?format=json&tag=alpha').expect(200))
      .body as ExportDocument;
    expect(doc.links.map((l) => l.title)).toEqual(['Mine']);
  });

  it('requires a session', async () => {
    const res = await anonymous(t.app).get('/api/export?format=json').expect(401);
    expect(Object.keys(res.body).sort()).toEqual(['error', 'message', 'requestId', 'statusCode']);
  });

  it('is data-isolated: a foreign folderId is a 404 like a missing one', async () => {
    await expectIsolated(t.app, users, {
      create: async () => {
        const folder = await t.db.prisma.folder.create({
          data: { userId: users.owner.userId, name: 'Private' },
        });
        return folder.id;
      },
      // HTML: the JSON file carries `exportedAt`, which differs between two calls.
      read: (agent, id) => agent.get(`/api/export?format=html&folderId=${id}`),
      skip: {
        update: 'export is read-only',
        remove: 'export is read-only',
        list: 'the export is not a list of resources; see the leak tests above',
        reference: 'the folder id is the read filter itself, covered by read',
      },
    });
  });
  it('429 after 5 exports in a minute', async () => {
    const agent = asUser(t.app, users.owner);
    for (let i = 0; i < 5; i++) {
      await agent.get('/api/export?format=json').expect(200);
    }
    const res = await agent.get('/api/export?format=json').expect(429);
    expect(res.body).toMatchObject({ statusCode: 429 });
  });
});
