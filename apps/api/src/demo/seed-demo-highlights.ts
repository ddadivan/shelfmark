import { randomUUID } from 'node:crypto';
import {
  buildHighlightSelector,
  HIGHLIGHT_ORIGIN,
  READER_ARTICLE_VERSION,
  READER_BLOCK_KIND,
  readerArticleText,
  type ReaderArticle,
} from '@shelfmark/contracts';
import type { Prisma } from '../generated/prisma/client';
import { newBlock } from '../reader/extract/new-block';
import { DEMO_READER_COPIES } from './models/demo-reader-copies.const';

const WORDS_PER_MINUTE = 200;

/**
 * Stores the demo Reader copies and their highlights for one new demo user inside the caller's
 * transaction (two bulk statements). `linkIds` maps a seed link `url` to its id; a copy whose link
 * is not in the seed is skipped. Offsets, context and hash come from the same canonical text the
 * API anchors on; a quote that is not in its copy is a bug in the seed and throws.
 */
export async function seedDemoHighlights(
  tx: Prisma.TransactionClient,
  userId: string,
  linkIds: ReadonlyMap<string, string>,
  linkCreatedAt: ReadonlyMap<string, Date>,
  now: Date,
): Promise<void> {
  const copies: Prisma.LinkReaderArticleCreateManyInput[] = [];
  const highlights: Prisma.HighlightCreateManyInput[] = [];
  for (const copy of DEMO_READER_COPIES) {
    const linkId = linkIds.get(copy.url);
    if (linkId === undefined) continue;
    const article: ReaderArticle = {
      version: READER_ARTICLE_VERSION,
      title: copy.title,
      author: null,
      publishedAt: null,
      minutes: Math.max(
        1,
        Math.round(copy.paragraphs.join(' ').split(/\s+/u).length / WORDS_PER_MINUTE),
      ),
      blocks: copy.paragraphs.map((text) =>
        newBlock(READER_BLOCK_KIND.Paragraph, {
          text,
          spans: [{ text, href: null, code: false, emphasis: false, strong: false }],
        }),
      ),
    };
    const canonical = readerArticleText(article);
    copies.push({
      linkId,
      userId,
      article: JSON.parse(JSON.stringify(article)) as Prisma.InputJsonValue,
      failed: false,
      extractedAt: now,
    });
    const savedAt = linkCreatedAt.get(copy.url) ?? now;
    copy.highlights.forEach((entry, index) => {
      const start = canonical.text.indexOf(entry.quote);
      const selector =
        start === -1 ? null : buildHighlightSelector(canonical, start, start + entry.quote.length);
      if (selector === null) throw new Error(`Seed highlight not in its copy: ${copy.url}`);
      highlights.push({
        id: randomUUID(),
        userId,
        linkId,
        ...selector,
        anchored: true,
        note: entry.note ?? null,
        origin: HIGHLIGHT_ORIGIN.Own,
        // Distinct, after the save, never later than the demo creation.
        createdAt: new Date(Math.min(now.getTime(), savedAt.getTime() + (index + 1) * 60_000)),
        updatedAt: new Date(Math.min(now.getTime(), savedAt.getTime() + (index + 1) * 60_000)),
      });
    });
  }
  if (copies.length === 0) return;
  await tx.linkReaderArticle.createMany({ data: copies });
  await tx.highlight.createMany({ data: highlights });
}
