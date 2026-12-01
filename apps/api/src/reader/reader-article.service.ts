import { Injectable, Logger } from '@nestjs/common';
import {
  LINK_KIND,
  READER_ARTICLE_VERSION,
  type ReaderArticle,
  type ReaderArticleResponse,
} from '@shelfmark/contracts';
import { HighlightsService } from './highlights/highlights.service';
import type { Prisma } from '../generated/prisma/client';
import { SafeFetcherService } from '../fetcher/safe-fetcher.service';
import { readLinkSavePrefs } from '../links/link-save-prefs';
import { PrismaService } from '../prisma/prisma.service';
import { extractReaderArticle } from './extract/extract-reader-article';
import { READER_CACHE } from './models/reader-cache.const';
import { READER_KEPT_ATTEMPT_KEY } from './models/reader-kept-attempt-key.const';
import { READER_STORE_TRANSACTION } from './models/reader-store-transaction.const';
import { READER_FETCH_LIMITS } from './models/reader-fetch-limits.const';
import type { ReaderFetchOutcome } from './models/reader-fetch-outcome.interface';
import { parseStoredArticle, storedArticleVersion } from './parse-stored-article';
import { requireLiveLink } from '../links/link-ownership';

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 299;
/** `store` kept the older copy because a re-extraction would orphan an anchored highlight. */
const KEPT_OLDER_COPY = Symbol('keptOlderCopy');
/** The time of the last attempt that kept the older copy (`null` when none is recorded). */
function keptAttemptAt(stored: unknown): number | null {
  if (typeof stored !== 'object' || stored === null) return null;
  const value: unknown = Reflect.get(stored, READER_KEPT_ATTEMPT_KEY);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

const NO_ARTICLE: ReaderArticleResponse = { article: null, savedAt: null };

/**
 * Reader text of the session user's own live link (`READER_ENDPOINT.Article`). A stored result
 * (`link_reader_articles`) is answered without a request; otherwise the page is fetched through
 * `SafeFetcherService` (never inside a transaction), extracted with parse5 into typed blocks and
 * stored, but only while the link still has the URL that was fetched. "Fetch previews" off answers
 * no article without any request; a video answers none without one too (its page is a player). A
 * failed fetch is stored as failed and asked again after `READER_CACHE.FailedRetryMs`. Logs never
 * carry the URL or the text.
 */
@Injectable()
export class ReaderArticleService {
  private readonly logger = new Logger(ReaderArticleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fetcher: SafeFetcherService,
    private readonly highlights: HighlightsService,
  ) {}

  /** A foreign, missing or trashed link is the same 404. */
  async article(userId: string, linkId: string): Promise<ReaderArticleResponse> {
    const link = await requireLiveLink(this.prisma, userId, linkId, {
      select: { url: true, title: true, kind: true },
    });
    if (!(await readLinkSavePrefs(this.prisma, userId)).fetchPreviews) return NO_ARTICLE;

    const stored = await this.prisma.linkReaderArticle.findFirst({
      where: { linkId, userId },
      select: { article: true, failed: true, extractedAt: true },
    });
    let outdated: { article: ReaderArticle; savedAt: string } | null = null;
    if (stored) {
      if (!stored.failed && stored.article === null) return NO_ARTICLE;
      const article = stored.failed ? null : parseStoredArticle(stored.article);
      if (article !== null) {
        // An article of an older shape reads as it is (upgraded) and is extracted again below.
        const savedAt = stored.extractedAt.toISOString();
        if (storedArticleVersion(stored.article) >= READER_ARTICLE_VERSION) {
          return { article, savedAt };
        }
        outdated = { article, savedAt };
        // A recent attempt left this copy in place (or the page could not be read): not again yet.
        const attempt = keptAttemptAt(stored.article);
        if (attempt !== null && Date.now() - attempt < READER_CACHE.FailedRetryMs) {
          return { article, savedAt };
        }
      }
      const retryDue = Date.now() - stored.extractedAt.getTime() >= READER_CACHE.FailedRetryMs;
      if (stored.failed && !retryDue) return NO_ARTICLE;
    }
    if (link.kind === LINK_KIND.Video) {
      return outdated ? { article: outdated.article, savedAt: outdated.savedAt } : NO_ARTICLE;
    }

    const outcome = await this.load(link.url, link.title);
    if (outdated !== null && outcome.article === null) {
      // The page cannot be read now (or no longer has an article): keep the older text.
      await this.markKept(userId, linkId);
      return { article: outdated.article, savedAt: outdated.savedAt };
    }
    const written = await this.store(userId, linkId, link.url, outcome, outdated !== null);
    if (written === KEPT_OLDER_COPY && outdated !== null) {
      // A highlight would lose its place in the new copy: the older copy stays (ADR 0063).
      await this.markKept(userId, linkId);
      return { article: outdated.article, savedAt: outdated.savedAt };
    }
    const extractedAt = written === KEPT_OLDER_COPY ? null : written;
    return {
      article: outcome.article,
      savedAt: outcome.article === null ? null : (extractedAt?.toISOString() ?? null),
    };
  }

  private async load(url: string, title: string): Promise<ReaderFetchOutcome> {
    const startedAt = Date.now();
    try {
      const page = await this.fetcher.fetch(url, READER_FETCH_LIMITS);
      if (page.status < HTTP_OK_MIN || page.status > HTTP_OK_MAX) {
        return { article: null, failed: true };
      }
      const article = extractReaderArticle(page.body, title, page.finalUrl);
      this.logger.log(
        `Reader extraction: ${article === null ? 'none' : `${article.blocks.length} blocks`} in ${Date.now() - startedAt} ms`,
      );
      return { article, failed: false };
    } catch (error) {
      // A blocked address, DNS, timeout, size or a page that is not HTML: no article for now.
      this.logger.log(`Reader fetch failed: ${error instanceof Error ? error.name : 'unknown'}`);
      return { article: null, failed: true };
    }
  }

  /**
   * Written only for the user's live link that still has the fetched URL (a URL change meanwhile
   * deleted the old row and must not get it back), replacing an older result. Answers the stored
   * `extracted_at` (the time of the copy), `null` when nothing was written, or `KEPT_OLDER_COPY`.
   *
   * A new article is written in one transaction with the re-anchoring of the link's highlights
   * (ADR 0063): under the `highlights:` lock every highlight is resolved against the new copy; a
   * version upgrade (`upgrade`, same URL, older copy stored) that would orphan a highlight that is
   * anchored now keeps the older copy and writes nothing. Otherwise the copy and the new anchors
   * are stored together. A result without an article is one statement and touches no highlight.
   */
  private async store(
    userId: string,
    linkId: string,
    url: string,
    outcome: ReaderFetchOutcome,
    upgrade: boolean,
  ): Promise<Date | null | typeof KEPT_OLDER_COPY> {
    const article = outcome.article;
    if (article === null) return this.write(this.prisma, userId, linkId, url, outcome);
    return this.prisma.$transaction(async (tx) => {
      const plan = await this.highlights.planReanchor(tx, userId, linkId, article);
      if (upgrade && plan.wouldOrphan) return KEPT_OLDER_COPY;
      const extractedAt = await this.write(tx, userId, linkId, url, outcome);
      if (extractedAt !== null) await this.highlights.applyReanchor(tx, userId, linkId, plan);
      return extractedAt;
    }, READER_STORE_TRANSACTION);
  }

  /** Records that the older copy was kept now, so the next open does not extract again at once. */
  private async markKept(userId: string, linkId: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE link_reader_articles
      SET article = jsonb_set(article, ARRAY[${READER_KEPT_ATTEMPT_KEY}], to_jsonb(${Date.now()}::bigint))
      WHERE link_id = ${linkId}::uuid AND user_id = ${userId}::uuid AND article IS NOT NULL`;
  }

  private async write(
    db: Pick<Prisma.TransactionClient, '$queryRaw'>,
    userId: string,
    linkId: string,
    url: string,
    outcome: ReaderFetchOutcome,
  ): Promise<Date | null> {
    const json =
      outcome.article === null ? null : JSON.stringify(outcome.article satisfies ReaderArticle);
    const rows = await db.$queryRaw<{ extracted_at: Date }[]>`
      INSERT INTO link_reader_articles (link_id, user_id, article, failed, extracted_at)
      SELECT l.id, l.user_id, ${json}::jsonb, ${outcome.failed}, now()
      FROM links l
      WHERE l.id = ${linkId}::uuid AND l.user_id = ${userId}::uuid
        AND l.deleted_at IS NULL AND l.url = ${url}
      ON CONFLICT (link_id) DO UPDATE
        SET article = EXCLUDED.article, failed = EXCLUDED.failed, extracted_at = EXCLUDED.extracted_at
      RETURNING extracted_at`;
    return rows[0]?.extracted_at ?? null;
  }
}
