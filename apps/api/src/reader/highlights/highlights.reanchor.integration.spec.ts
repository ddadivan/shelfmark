import { readFileSync } from 'node:fs';
import {
  HIGHLIGHT_ORIGIN,
  readerArticleText,
  type ReaderArticle,
  type ReaderArticleResponse,
} from '@shelfmark/contracts';
import { vi } from 'vitest';
import { createAuthTestApp } from '../../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../../test-utils/isolation/create-isolation-users';
import { asUser } from '../../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../../test-utils/reset-rate-limits';
import { seedLink } from '../../../test-utils/seed-link';
import { SafeFetcherService } from '../../fetcher/safe-fetcher.service';
import { parseStoredArticle } from '../parse-stored-article';
import type { Highlight as HighlightRow } from '../../generated/prisma/client';

const URL_A = 'https://bread.test/slow';
const HTML = readFileSync(new URL('../fixtures/article.html', import.meta.url), 'utf8');
const SENTENCE = 'Good bread needs time more than it needs skill.';
const OLD_HASH = 'f'.repeat(64);

function legacy(...paragraphs: string[]): unknown {
  return {
    title: 'Old title',
    author: null,
    publishedAt: null,
    minutes: 1,
    blocks: paragraphs.map((text) => ({ kind: 'paragraph', text, items: [], imageUrl: null })),
  };
}

describe('highlights are re-anchored when a new copy is stored', () => {
  const fetch = vi.fn<SafeFetcherService['fetch']>();
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;

  beforeAll(async () => {
    t = await createAuthTestApp({
      overrides: [{ provide: SafeFetcherService, useValue: { fetch } }],
    });
  });

  beforeEach(async () => {
    fetch.mockReset();
    fetch.mockResolvedValue({
      finalUrl: URL_A,
      status: 200,
      contentType: 'text/html',
      body: HTML,
    });
    resetRateLimits(t.app);
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
  });

  afterEach(async () => {
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  const link = (): Promise<string> =>
    seedLink(t.db.prisma, users.owner.userId, { url: URL_A, title: 'Bread' });
  const read = async (id: string): Promise<ReaderArticleResponse> =>
    (await a.get(`/api/links/${id}/reader`).expect(200)).body as ReaderArticleResponse;
  const storeCopy = (linkId: string, article: unknown) =>
    t.db.prisma.linkReaderArticle.create({
      data: {
        linkId,
        userId: users.owner.userId,
        article: article as object,
        extractedAt: new Date('2026-10-01T08:30:00.000Z'),
      },
    });
  const highlight = (linkId: string, text: string, offset = 999, anchored = true, origin = 'own') =>
    t.db.prisma.highlight.create({
      data: {
        userId: users.owner.userId,
        linkId,
        text,
        prefix: '',
        suffix: '',
        startOffset: offset,
        endOffset: offset + text.length,
        textHash: OLD_HASH,
        anchored,
        origin,
        fromName: origin === HIGHLIGHT_ORIGIN.Received ? 'Ana' : null,
      },
    });
  const row = (id: string): Promise<HighlightRow> =>
    t.db.prisma.highlight.findUniqueOrThrow({ where: { id } });
  const storedCanonical = async (linkId: string) => {
    const stored = await t.db.prisma.linkReaderArticle.findUniqueOrThrow({ where: { linkId } });
    return readerArticleText(parseStoredArticle(stored.article) as ReaderArticle);
  };

  it('anchors the highlights of a link on its first copy (after a new page, for example)', async () => {
    const id = await link();
    const mine = await highlight(id, SENTENCE);
    const received = await highlight(id, 'asks almost nothing of you', 1, true, 'received');
    await read(id);
    const canonical = await storedCanonical(id);

    const first = await row(mine.id);
    expect(first).toMatchObject({
      anchored: true,
      startOffset: canonical.text.indexOf(SENTENCE),
      endOffset: canonical.text.indexOf(SENTENCE) + SENTENCE.length,
      textHash: canonical.hash,
    });
    expect(first.suffix.length).toBeGreaterThan(0);
    expect(first.text).toBe(SENTENCE);
    const second = await row(received.id);
    expect(second.anchored).toBe(true);
    expect(canonical.text.slice(second.startOffset, second.endOffset)).toBe(
      'asks almost nothing of you',
    );
    expect(second.origin).toBe(HIGHLIGHT_ORIGIN.Received);
  });

  it('orphans a highlight that is not in the first copy, keeps it, and revives it later', async () => {
    const id = await link();
    const gone = await highlight(id, 'a sentence the page never had');
    await read(id);
    expect(await row(gone.id)).toMatchObject({
      anchored: false,
      startOffset: 999,
      text: 'a sentence the page never had',
    });
    // The page now has it: the next write of a copy finds it again.
    await t.db.prisma.highlight.update({
      where: { id: gone.id },
      data: { text: 'The finished loaf.' },
    });
    await t.db.prisma.linkReaderArticle.update({
      where: { linkId: id },
      data: { failed: true, article: undefined, extractedAt: new Date(0) },
    });
    await read(id);
    const canonical = await storedCanonical(id);
    expect(await row(gone.id)).toMatchObject({
      anchored: true,
      startOffset: canonical.text.indexOf('The finished loaf.'),
      textHash: canonical.hash,
    });
  });

  describe('a version upgrade (an older copy is stored)', () => {
    it('replaces the copy and moves the highlights when every anchored one still anchors', async () => {
      const id = await link();
      await storeCopy(id, legacy('Intro before the article.', SENTENCE));
      const oldCanonical = readerArticleText(
        parseStoredArticle(legacy('Intro before the article.', SENTENCE)) as ReaderArticle,
      );
      const mine = await highlight(id, SENTENCE, oldCanonical.text.indexOf(SENTENCE));
      const result = await read(id);
      expect(result.article?.title).toBe('Slow bread at home');
      const canonical = await storedCanonical(id);
      expect(await row(mine.id)).toMatchObject({
        anchored: true,
        startOffset: canonical.text.indexOf(SENTENCE),
        textHash: canonical.hash,
      });
    });

    it('keeps the older copy and the anchors when a highlight would be orphaned', async () => {
      const id = await link();
      await storeCopy(id, legacy('A passage only the old copy has.'));
      const mine = await highlight(id, 'only the old copy', 10, true);
      const before = await row(mine.id);
      const result = await read(id);
      expect(result.article?.title).toBe('Old title');
      expect(result.savedAt).toBe('2026-10-01T08:30:00.000Z');
      expect(await row(mine.id)).toEqual(before);
      const stored = await t.db.prisma.linkReaderArticle.findUniqueOrThrow({
        where: { linkId: id },
      });
      expect(stored.extractedAt.toISOString()).toBe('2026-10-01T08:30:00.000Z');
      expect(stored.article).toMatchObject({ title: 'Old title' });
    });

    it('does not count an already orphaned highlight as a reason to keep the old copy', async () => {
      const id = await link();
      await storeCopy(id, legacy('Whatever the old copy said.'));
      const orphan = await highlight(id, 'not anywhere at all', 0, false);
      const result = await read(id);
      expect(result.article?.title).toBe('Slow bread at home');
      expect((await row(orphan.id)).anchored).toBe(false);
    });

    it('keeps the old copy for a received highlight too', async () => {
      const id = await link();
      await storeCopy(id, legacy('Shared passage lives here.'));
      await highlight(id, 'Shared passage', 0, true, 'received');
      expect((await read(id)).article?.title).toBe('Old title');
    });
  });

  it('is written and rolled back together: a link without highlights is stored as before', async () => {
    const id = await link();
    expect((await read(id)).article?.title).toBe('Slow bread at home');
    expect(await t.db.prisma.highlight.count()).toBe(0);
    expect(
      await t.db.prisma.linkReaderArticle.count({ where: { linkId: id, failed: false } }),
    ).toBe(1);
  });

  it('keeps the highlights and deletes the share when PATCH gives the link a new page', async () => {
    const id = await link();
    await read(id);
    const mine = await highlight(id, SENTENCE, 0);
    await t.db.prisma.linkShare.create({
      data: { userId: users.owner.userId, linkId: id, token: 'a'.repeat(22) },
    });
    await a.patch(`/api/links/${id}`).send({ title: 'Renamed' }).expect(200);
    expect(await t.db.prisma.linkShare.count({ where: { linkId: id } })).toBe(1);

    await a.patch(`/api/links/${id}`).send({ url: 'https://bread.test/other' }).expect(200);
    expect(await t.db.prisma.linkShare.count({ where: { linkId: id } })).toBe(0);
    expect(await t.db.prisma.linkReaderArticle.count({ where: { linkId: id } })).toBe(0);
    expect(await row(mine.id)).toMatchObject({ text: SENTENCE, linkId: id });
  });
});
