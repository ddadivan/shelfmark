import {
  READER_ARTICLE_VERSION,
  READER_BLOCK_KIND,
  readerArticleText,
  type ReaderArticle,
} from '@shelfmark/contracts';
import { newBlock } from '../src/reader/extract/new-block';
import type { PrismaService } from '../src/prisma/prisma.service';
import { seedLink } from './seed-link';
import type { SeedLinkOptions } from './models/seed-link-options.interface';

/** A stored Reader copy made of one paragraph per text (`minutes` as given, default 4). */
export function copyOf(texts: string[], minutes = 4): ReaderArticle {
  return {
    version: READER_ARTICLE_VERSION,
    title: 'Bread',
    author: null,
    publishedAt: null,
    minutes,
    blocks: texts.map((text) =>
      newBlock(READER_BLOCK_KIND.Paragraph, {
        text,
        spans: [{ text, href: null, code: false, emphasis: false, strong: false }],
      }),
    ),
  };
}

/** Offsets of `quote` in the canonical text of `article`. */
export function rangeOf(
  article: ReaderArticle,
  quote: string,
): { startOffset: number; endOffset: number } {
  const start = readerArticleText(article).text.indexOf(quote);
  if (start === -1) throw new Error('quote not in the copy');
  return { startOffset: start, endOffset: start + quote.length };
}

/** A link of `userId` with a stored Reader copy; returns its id. */
export async function seedLinkWithCopy(
  prisma: PrismaService,
  userId: string,
  article: ReaderArticle,
  options: SeedLinkOptions = {},
): Promise<string> {
  const id = await seedLink(prisma, userId, options);
  await prisma.linkReaderArticle.create({
    data: {
      linkId: id,
      userId,
      article: JSON.parse(JSON.stringify(article)),
      extractedAt: new Date(),
    },
  });
  return id;
}
