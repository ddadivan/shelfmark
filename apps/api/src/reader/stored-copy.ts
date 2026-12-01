import { ConflictException } from '@nestjs/common';
import { readerArticleText, type ReaderArticle } from '@shelfmark/contracts';
import type { Prisma } from '../generated/prisma/client';
import { requireLiveLink } from '../links/link-ownership';
import { STORED_COPY_ERROR_MESSAGE } from './models/stored-copy-error-message.const';
import { parseStoredArticle } from './parse-stored-article';

/**
 * The stored copy of the session user's own live link, read from the database only (no fetch, ever):
 * a foreign, missing or trashed link is a 404, a link without a copy (or a copy without text) a 409.
 */
export async function requireStoredCopy(
  db: Pick<Prisma.TransactionClient, 'link' | 'linkReaderArticle'>,
  userId: string,
  linkId: string,
): Promise<ReaderArticle> {
  await requireLiveLink(db, userId, linkId, { select: { id: true } });
  const stored = await db.linkReaderArticle.findFirst({
    where: { linkId, userId },
    select: { article: true, failed: true },
  });
  const article = stored === null || stored.failed ? null : parseStoredArticle(stored.article);
  if (article === null || readerArticleText(article, { hash: false }).text === '') {
    throw new ConflictException(STORED_COPY_ERROR_MESSAGE.NoCopy);
  }
  return article;
}
