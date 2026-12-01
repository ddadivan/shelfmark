import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  buildHighlightSelector,
  DEMO_LIMIT,
  HIGHLIGHT_ERROR_MESSAGE,
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  HIGHLIGHT_SORT,
  LINK_ERROR_MESSAGE,
  LINK_IMAGE_KIND,
  highlightBlockNumber,
  highlightContext,
  normalizeReaderText,
  readerArticleText,
  resolveHighlightAnchor,
  searchTerms,
  type CreateHighlightRequest,
  type Highlight,
  type HighlightArticlesResponse,
  type HighlightListItem,
  type HighlightListQuery,
  type HighlightListResponse,
  type HighlightRevisitResponse,
  type HighlightSummaryResponse,
  type LinkHighlightsResponse,
  type NormalizedReaderText,
  type ReaderArticle,
  type ReaderText,
} from '@shelfmark/contracts';
import { paginate } from '../../common/pagination/paginate';
import { escapeLike } from '../../common/util/escape-like';
import { Prisma, type Highlight as HighlightRow } from '../../generated/prisma/client';
import { requireLiveLink, requireOwnedOr404 } from '../../links/link-ownership';
import { imagePath } from '../../links/to-link-response';
import { PrismaService } from '../../prisma/prisma.service';
import { parseStoredArticle } from '../parse-stored-article';
import { decodeHighlightCursor, encodeHighlightCursor, isIsoTime } from './highlight-cursor';
import { HIGHLIGHT_LOCK_PREFIX } from './models/highlight-lock-prefix.const';
import type { ReceivedHighlightInput } from './models/received-highlight-input.interface';
import type { ReanchorPlan } from './models/reanchor-plan.interface';
import type { ReanchorRow } from './models/reanchor-row.interface';
import type { ReanchorUpdate } from './models/reanchor-update.interface';
import { normalizeNote, toHighlight } from './to-highlight';

const MS_PER_DAY = 86_400_000;
const ARTICLE_ITEMS_PER_GROUP = 2;
const INVALID_PASSAGE = 'The selection is not a valid passage';

/** The link columns a listed highlight needs (the favicon path is built like a link card's). */
const LINK_REF_SELECT = {
  id: true,
  title: true,
  host: true,
  titleSortKey: true,
  captureAttemptedAt: true,
  images: { select: { kind: true, sha256: true } },
} satisfies Prisma.LinkSelect;

type LinkRefRow = Prisma.LinkGetPayload<{ select: typeof LINK_REF_SELECT }>;

/** Reading order: anchored by position, orphaned ones last. */
const READING_ORDER: Prisma.HighlightOrderByWithRelationInput[] = [
  { anchored: 'desc' },
  { startOffset: 'asc' },
  { id: 'asc' },
];

/**
 * Highlights (ADR 0063): passages of the session user's stored Reader copy, anchored by a text
 * quote. Every query filters by the session `userId`; a foreign, missing or trashed object is a
 * 404. Writes run under the per-user `highlights:` advisory lock (never taken with another lock),
 * so the caps and the overlap check cannot be raced. The server rebuilds the canonical text from
 * its own copy and computes prefix, suffix and hash itself; received rows are read-only. Logs carry
 * counts only, never passages, notes or names.
 */
@Injectable()
export class HighlightsService {
  private readonly logger = new Logger(HighlightsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---- link scoped -----------------------------------------------------------------------------

  /** The user's highlights of one live link, reading order, orphaned last. */
  async forLink(userId: string, linkId: string): Promise<LinkHighlightsResponse> {
    await requireLiveLink(this.prisma, userId, linkId, { select: { id: true } });
    const rows = await this.prisma.highlight.findMany({
      where: { userId, linkId },
      orderBy: READING_ORDER,
    });
    const blocks = await this.blockNumbers(userId, rows);
    return { items: rows.map((row) => toHighlight(row, blocks.get(row.id) ?? null)) };
  }

  /**
   * Creates an own highlight: 404 for a foreign, missing or trashed link, 409 without a stored copy
   * (`NoCopy`), when `slice(start, end) !== text` (`Stale`), when the range overlaps an own
   * highlight of the link (`Overlap`) or a cap is reached.
   */
  async create(
    userId: string,
    linkId: string,
    request: CreateHighlightRequest,
    isDemo = false,
  ): Promise<Highlight> {
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      await requireLiveLink(tx, userId, linkId, { select: { id: true } });

      const stored = await tx.linkReaderArticle.findFirst({
        where: { linkId, userId },
        select: { article: true, failed: true },
      });
      const article = stored === null || stored.failed ? null : parseStoredArticle(stored.article);
      if (article === null) throw new ConflictException(HIGHLIGHT_ERROR_MESSAGE.NoCopy);

      const canonical = readerArticleText(article);
      if (canonical.text.slice(request.startOffset, request.endOffset) !== request.text) {
        throw new ConflictException(HIGHLIGHT_ERROR_MESSAGE.Stale);
      }
      const selector = buildHighlightSelector(canonical, request.startOffset, request.endOffset);
      if (selector === null) throw new BadRequestException(INVALID_PASSAGE);

      if ((await tx.highlight.count({ where: { userId, linkId } })) >= HIGHLIGHT_LIMIT.PerLinkMax) {
        throw new ConflictException(HIGHLIGHT_ERROR_MESSAGE.PerLink);
      }
      if (
        (await tx.highlight.count({ where: { userId } })) >=
        (isDemo ? DEMO_LIMIT.MaxHighlights : HIGHLIGHT_LIMIT.PerUserMax)
      ) {
        throw new ConflictException(HIGHLIGHT_ERROR_MESSAGE.PerUser);
      }

      const overlapping = await tx.highlight.count({
        where: {
          userId,
          linkId,
          origin: HIGHLIGHT_ORIGIN.Own,
          anchored: true,
          startOffset: { lt: selector.endOffset },
          endOffset: { gt: selector.startOffset },
        },
      });
      if (overlapping > 0) throw new ConflictException(HIGHLIGHT_ERROR_MESSAGE.Overlap);

      const row = await tx.highlight.create({
        data: {
          userId,
          linkId,
          text: selector.text,
          prefix: selector.prefix,
          suffix: selector.suffix,
          startOffset: selector.startOffset,
          endOffset: selector.endOffset,
          textHash: selector.textHash,
          anchored: true,
          note: normalizeNote(request.note),
          origin: HIGHLIGHT_ORIGIN.Own,
        },
      });
      return toHighlight(row, highlightBlockNumber(canonical, row.startOffset));
    });
  }

  /**
   * Adds received copies (Save to my shelf, ADR 0063 section 4) to a live link of the user and returns
   * how many rows were added. Snapshots: `origin = received`, read-only, never touching own rows.
   * A text the link already holds as a received copy is skipped (saving again adds nothing, also
   * under concurrency: the lock here and the partial unique index), and copies beyond the per-link
   * and per-user caps are left out. When the link has a stored copy each passage is resolved against
   * it now; otherwise (or when it is not found) the row waits unanchored for the next copy, which
   * `planReanchor` resolves like any other row.
   */
  async addReceived(
    userId: string,
    linkId: string,
    items: readonly ReceivedHighlightInput[],
    isDemo = false,
  ): Promise<number> {
    if (items.length === 0) return 0;
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      await requireLiveLink(tx, userId, linkId, { select: { id: true } });

      const perLink = await tx.highlight.count({ where: { userId, linkId } });
      const perUser = await tx.highlight.count({ where: { userId } });
      const room = Math.min(
        HIGHLIGHT_LIMIT.PerLinkMax - perLink,
        (isDemo ? DEMO_LIMIT.MaxHighlights : HIGHLIGHT_LIMIT.PerUserMax) - perUser,
      );
      if (room <= 0) return 0;

      const held = await tx.highlight.findMany({
        where: {
          userId,
          linkId,
          origin: HIGHLIGHT_ORIGIN.Received,
          text: { in: items.map((item) => item.text) },
        },
        select: { text: true },
      });
      const seen = new Set(held.map((row) => row.text));
      const fresh = items
        .filter((item) => {
          if (seen.has(item.text)) return false;
          seen.add(item.text);
          return true;
        })
        .slice(0, room);
      if (fresh.length === 0) return 0;

      const stored = await tx.linkReaderArticle.findFirst({
        where: { linkId, userId },
        select: { article: true, failed: true },
      });
      const article = stored === null || stored.failed ? null : parseStoredArticle(stored.article);
      const canonical = article === null ? null : readerArticleText(article);

      const { count } = await tx.highlight.createMany({
        data: fresh.map((item) => {
          const anchor = canonical === null ? null : resolveHighlightAnchor(canonical, item);
          const base = {
            userId,
            linkId,
            text: item.text,
            note: normalizeNote(item.note),
            origin: HIGHLIGHT_ORIGIN.Received,
            fromName: item.fromName,
          };
          if (canonical === null || anchor === null || !anchor.anchored) {
            return {
              ...base,
              prefix: item.prefix,
              suffix: item.suffix,
              startOffset: item.startOffset,
              endOffset: item.endOffset,
              textHash: item.textHash,
              anchored: false,
            };
          }
          return {
            ...base,
            ...highlightContext(canonical, anchor.startOffset, anchor.endOffset),
            startOffset: anchor.startOffset,
            endOffset: anchor.endOffset,
            textHash: canonical.hash,
            anchored: true,
          };
        }),
        skipDuplicates: true,
      });
      this.logger.log(
        `Received highlights saved: ${count} added, ${items.length - count} left out`,
      );
      return count;
    });
  }

  // ---- by highlight id ---------------------------------------------------------------------------

  /** Sets or clears the note of an own highlight. A received, foreign or missing one is a 404. */
  async updateNote(userId: string, id: string, note: string | null): Promise<Highlight> {
    const changed = await this.prisma.highlight.updateMany({
      where: { id, userId, origin: HIGHLIGHT_ORIGIN.Own },
      data: { note: normalizeNote(note), updatedAt: new Date() },
    });
    if (changed.count === 0) throw new NotFoundException(HIGHLIGHT_ERROR_MESSAGE.NotFound);
    const row = requireOwnedOr404(
      await this.prisma.highlight.findFirst({ where: { id, userId } }),
      HIGHLIGHT_ERROR_MESSAGE.NotFound,
    );
    const blocks = await this.blockNumbers(userId, [row]);
    return toHighlight(row, blocks.get(row.id) ?? null);
  }

  /** Removes an own or received highlight; a foreign or missing one is a 404. */
  async remove(userId: string, id: string): Promise<void> {
    const removed = await this.prisma.highlight.deleteMany({ where: { id, userId } });
    if (removed.count === 0) throw new NotFoundException(HIGHLIGHT_ERROR_MESSAGE.NotFound);
  }

  // ---- across links ------------------------------------------------------------------------------

  /** `sort=newest` (default, also search): a keyset page of highlights of live links. */
  async listNewest(userId: string, query: HighlightListQuery): Promise<HighlightListResponse> {
    const limit = query.limit ?? HIGHLIGHT_LIMIT.ListPageMax;
    const and: Prisma.HighlightWhereInput[] = [...this.termConditions(query.q)];
    if (query.cursor !== undefined) {
      const cursor = decodeHighlightCursor(query.cursor, HIGHLIGHT_SORT.Newest);
      if (!isIsoTime(cursor.k)) throw new BadRequestException('Invalid cursor');
      const at = new Date(cursor.k);
      and.push({ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] });
    }
    const rows = await this.prisma.highlight.findMany({
      where: { userId, link: { userId, deletedAt: null }, AND: and },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { link: { select: LINK_REF_SELECT } },
    });
    const page = paginate(rows, limit, (last) =>
      encodeHighlightCursor({
        s: HIGHLIGHT_SORT.Newest,
        k: last.createdAt.toISOString(),
        id: last.id,
      }),
    );
    return { items: await this.toListItems(userId, page.items), nextCursor: page.nextCursor };
  }

  /**
   * `sort=article`: highlights grouped by article, a keyset page of articles ordered by their most
   * recent matching highlight (newest first), ties by link id. The cursor carries the group's
   * latest `created_at` (ISO) and the link id; an old title cursor is not an ISO instant and is a 400.
   */
  async listByArticle(
    userId: string,
    query: HighlightListQuery,
  ): Promise<HighlightArticlesResponse> {
    const limit = query.limit ?? HIGHLIGHT_LIMIT.ListPageMax;
    const terms = this.termConditions(query.q);
    const match: Prisma.HighlightWhereInput = { userId, AND: terms };
    const liveLinks: Prisma.LinkWhereInput = {
      userId,
      deletedAt: null,
      highlights: { some: match },
    };
    let after = Prisma.sql`TRUE`;
    if (query.cursor !== undefined) {
      const cursor = decodeHighlightCursor(query.cursor, HIGHLIGHT_SORT.Article);
      if (!isIsoTime(cursor.k)) throw new BadRequestException(LINK_ERROR_MESSAGE.InvalidCursor);
      const at = new Date(cursor.k);
      after = Prisma.sql`(max(h.created_at) < ${at}
        OR (max(h.created_at) = ${at} AND h.link_id > ${cursor.id}::uuid))`;
    }

    const [groupRows, total, articles] = await Promise.all([
      this.prisma.$queryRaw<{ id: string; latest: Date }[]>`
        SELECT h.link_id::text AS id, max(h.created_at) AS latest
        FROM highlights h
        JOIN links l ON l.id = h.link_id AND l.user_id = h.user_id
        WHERE h.user_id = ${userId}::uuid AND l.deleted_at IS NULL AND ${this.termSql(query.q)}
        GROUP BY h.link_id
        HAVING ${after}
        ORDER BY latest DESC, h.link_id ASC
        LIMIT ${limit + 1}`,
      this.prisma.highlight.count({
        where: { ...match, link: { userId, deletedAt: null } },
      }),
      this.prisma.link.count({ where: liveLinks }),
    ]);
    const pageGroups = paginate(groupRows, limit, (last) =>
      encodeHighlightCursor({
        s: HIGHLIGHT_SORT.Article,
        k: last.latest.toISOString(),
        id: last.id,
      }),
    );
    const linkRows = await this.prisma.link.findMany({
      where: { userId, deletedAt: null, id: { in: pageGroups.items.map((row) => row.id) } },
      select: {
        ...LINK_REF_SELECT,
        _count: { select: { highlights: { where: match } } },
      },
    });
    const byId = new Map(linkRows.map((link) => [link.id, link]));
    const page = {
      nextCursor: pageGroups.nextCursor,
      items: pageGroups.items.flatMap((row) => byId.get(row.id) ?? []),
    };

    const ids = await this.firstIds(
      userId,
      page.items.map((link) => link.id),
      query.q,
    );
    const rows =
      ids.length === 0
        ? []
        : await this.prisma.highlight.findMany({
            where: { userId, id: { in: ids } },
            orderBy: READING_ORDER,
          });
    const blocks = await this.blockNumbers(userId, rows);
    const byLink = new Map<string, Highlight[]>();
    for (const row of rows) {
      const list = byLink.get(row.linkId) ?? [];
      list.push(toHighlight(row, blocks.get(row.id) ?? null));
      byLink.set(row.linkId, list);
    }
    return {
      groups: page.items.map((link) => ({
        link: this.linkRef(link),
        count: link._count.highlights,
        items: byLink.get(link.id) ?? [],
      })),
      nextCursor: page.nextCursor,
      total,
      articles,
    };
  }

  /** Counts of the sidebar: highlights of live links and the live links that have some. */
  async summary(userId: string): Promise<HighlightSummaryResponse> {
    const rows = await this.prisma.$queryRaw<{ highlights: number; articles: number }[]>`
      SELECT count(*)::int AS highlights, count(DISTINCT h.link_id)::int AS articles
      FROM highlights h
      JOIN links l ON l.id = h.link_id AND l.user_id = h.user_id
      WHERE h.user_id = ${userId}::uuid AND l.deleted_at IS NULL`;
    return { highlights: rows[0]?.highlights ?? 0, articles: rows[0]?.articles ?? 0 };
  }

  // Revisit draws own highlights only, never received ones (author decision, Dec 2).
  /**
   * Up to `HIGHLIGHT_LIMIT.RevisitCount` random own highlights of live links, at least
   * `RevisitMinAgeDays` old, never one of `exclude` (the ones already shown).
   */
  async revisit(
    userId: string,
    exclude: readonly string[] = [],
    now: Date = new Date(),
  ): Promise<HighlightRevisitResponse> {
    const before = new Date(now.getTime() - HIGHLIGHT_LIMIT.RevisitMinAgeDays * MS_PER_DAY);
    const picked = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT h.id::text AS id
      FROM highlights h
      JOIN links l ON l.id = h.link_id AND l.user_id = h.user_id
      WHERE h.user_id = ${userId}::uuid AND h.origin = ${HIGHLIGHT_ORIGIN.Own}
        AND l.deleted_at IS NULL AND h.created_at <= ${before}
        AND h.id <> ALL(${[...exclude]}::uuid[])
      ORDER BY random()
      LIMIT ${HIGHLIGHT_LIMIT.RevisitCount}`;
    if (picked.length === 0) return { items: [] };
    const rows = await this.prisma.highlight.findMany({
      where: { userId, id: { in: picked.map((row) => row.id) } },
      include: { link: { select: LINK_REF_SELECT } },
    });
    const order = new Map(picked.map((row, index) => [row.id, index]));
    rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    return { items: await this.toListItems(userId, rows) };
  }

  // ---- re-anchoring (called by `ReaderArticleService` in its write transaction) ------------------

  /**
   * Takes the `highlights:` lock, reads the link's highlights `FOR UPDATE` and resolves each against
   * `article` (nothing is written). `wouldOrphan` is `true` when a highlight that is anchored now
   * would not be found in the new copy.
   */
  async planReanchor(
    tx: Prisma.TransactionClient,
    userId: string,
    linkId: string,
    article: ReaderArticle,
  ): Promise<ReanchorPlan> {
    await this.lock(tx, userId);
    const rows = await tx.$queryRaw<ReanchorRow[]>`
      SELECT id::text AS id, text, prefix, suffix, start_offset AS "startOffset",
             end_offset AS "endOffset", text_hash AS "textHash", anchored, origin,
             created_at AS "createdAt"
      FROM highlights
      WHERE user_id = ${userId}::uuid AND link_id = ${linkId}::uuid
      ORDER BY id
      FOR UPDATE`;
    const canonical = readerArticleText(article);
    // Folded once, and only if a highlight needs the third resolver step.
    let folded: NormalizedReaderText | null = null;
    const fold = (): NormalizedReaderText => (folded ??= normalizeReaderText(canonical.text));
    const resolved = new Map(
      rows.map((row) => [row.id, resolveHighlightAnchor(canonical, row, fold)] as const),
    );
    // Two own highlights must not share text (create refuses an overlap): when the new copy puts
    // two on overlapping ranges, the earlier one keeps its place and the later one is orphaned.
    const taken: { start: number; end: number }[] = [];
    const byAge = rows
      .filter((row) => row.origin === HIGHLIGHT_ORIGIN.Own)
      .sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime() || (x.id < y.id ? -1 : 1));
    for (const row of byAge) {
      const result = resolved.get(row.id);
      if (result === undefined || !result.anchored) continue;
      const clash = taken.some(
        (range) => range.start < result.endOffset && range.end > result.startOffset,
      );
      if (clash) {
        resolved.set(row.id, {
          anchored: false,
          startOffset: row.startOffset,
          endOffset: row.endOffset,
        });
      } else {
        taken.push({ start: result.startOffset, end: result.endOffset });
      }
    }

    const updates: ReanchorUpdate[] = [];
    let wouldOrphan = false;
    let anchored = 0;
    for (const row of rows) {
      const result = resolved.get(row.id) ?? {
        anchored: false,
        startOffset: row.startOffset,
        endOffset: row.endOffset,
      };
      if (result.anchored) anchored += 1;
      else if (row.anchored) wouldOrphan = true;
      const context = result.anchored
        ? highlightContext(canonical, result.startOffset, result.endOffset)
        : { prefix: row.prefix, suffix: row.suffix };
      const changed =
        result.anchored !== row.anchored ||
        (result.anchored &&
          (result.startOffset !== row.startOffset ||
            result.endOffset !== row.endOffset ||
            row.textHash !== canonical.hash ||
            context.prefix !== row.prefix ||
            context.suffix !== row.suffix));
      if (changed) {
        updates.push({
          id: row.id,
          anchored: result.anchored,
          startOffset: result.startOffset,
          endOffset: result.endOffset,
          ...context,
        });
      }
    }
    return {
      hash: canonical.hash,
      updates,
      wouldOrphan,
      anchored,
      orphaned: rows.length - anchored,
    };
  }

  /** Writes a plan from `planReanchor` (one statement); the rows are still locked by the caller. */
  async applyReanchor(
    tx: Prisma.TransactionClient,
    userId: string,
    linkId: string,
    plan: ReanchorPlan,
  ): Promise<void> {
    if (plan.updates.length === 0) return;
    const { updates } = plan;
    await tx.$executeRaw`
      UPDATE highlights h
      SET start_offset = v.start_offset, end_offset = v.end_offset, anchored = v.anchored,
          prefix = v.prefix, suffix = v.suffix,
          text_hash = CASE WHEN v.anchored THEN ${plan.hash} ELSE h.text_hash END
      FROM unnest(
        ${updates.map((u) => u.id)}::uuid[], ${updates.map((u) => u.startOffset)}::int[],
        ${updates.map((u) => u.endOffset)}::int[], ${updates.map((u) => u.anchored)}::boolean[],
        ${updates.map((u) => u.prefix)}::text[], ${updates.map((u) => u.suffix)}::text[]
      ) AS v(id, start_offset, end_offset, anchored, prefix, suffix)
      WHERE h.id = v.id AND h.user_id = ${userId}::uuid AND h.link_id = ${linkId}::uuid`;
    this.logger.log(
      `Highlights re-anchored: ${plan.anchored} anchored, ${plan.orphaned} orphaned, ${updates.length} written`,
    );
  }

  // ---- helpers -----------------------------------------------------------------------------------

  private async lock(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${HIGHLIGHT_LOCK_PREFIX + userId}, 0))`;
  }

  /** One `ILIKE` condition per search word over the passage and the note (wildcards escaped). */
  private termConditions(q: string | undefined): Prisma.HighlightWhereInput[] {
    return searchTerms(q).map((term) => {
      const escaped = escapeLike(term);
      return {
        OR: [
          { text: { contains: escaped, mode: 'insensitive' } },
          { note: { contains: escaped, mode: 'insensitive' } },
        ],
      };
    });
  }

  /** The same word conditions as SQL, for the one query Prisma cannot express (a window). */
  private termSql(q: string | undefined): Prisma.Sql {
    const parts = searchTerms(q).map((term) => {
      const pattern = `%${escapeLike(term)}%`;
      return Prisma.sql`(h.text ILIKE ${pattern} OR h.note ILIKE ${pattern})`;
    });
    return parts.length === 0 ? Prisma.sql`TRUE` : Prisma.join(parts, ' AND ');
  }

  /** The first `ARTICLE_ITEMS_PER_GROUP` matching highlights of each link, in reading order. */
  private async firstIds(
    userId: string,
    linkIds: string[],
    q: string | undefined,
  ): Promise<string[]> {
    if (linkIds.length === 0) return [];
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM (
        SELECT h.id::text AS id,
               row_number() OVER (
                 PARTITION BY h.link_id ORDER BY h.anchored DESC, h.start_offset, h.id
               ) AS position
        FROM highlights h
        WHERE h.user_id = ${userId}::uuid AND h.link_id = ANY(${linkIds}::uuid[])
          AND ${this.termSql(q)}
      ) ranked
      WHERE position <= ${ARTICLE_ITEMS_PER_GROUP}`;
    return rows.map((row) => row.id);
  }

  private linkRef(link: LinkRefRow): HighlightListItem['link'] {
    return {
      id: link.id,
      title: link.title,
      host: link.host,
      faviconUrl: imagePath(link, LINK_IMAGE_KIND.Favicon),
    };
  }

  private async toListItems(
    userId: string,
    rows: (HighlightRow & { link: LinkRefRow })[],
  ): Promise<HighlightListItem[]> {
    const blocks = await this.blockNumbers(userId, rows);
    return rows.map((row) => ({
      ...toHighlight(row, blocks.get(row.id) ?? null),
      link: this.linkRef(row.link),
    }));
  }

  /**
   * "Paragraph N" of the anchored highlights, derived from the stored copy of each link (one query
   * for all links of the page). Orphaned highlights and links without a usable copy have none.
   */
  private async blockNumbers(
    userId: string,
    rows: readonly HighlightRow[],
  ): Promise<Map<string, number | null>> {
    const numbers = new Map<string, number | null>();
    const linkIds = [...new Set(rows.filter((row) => row.anchored).map((row) => row.linkId))];
    if (linkIds.length === 0) return numbers;
    const copies = await this.prisma.linkReaderArticle.findMany({
      where: { userId, linkId: { in: linkIds }, failed: false },
      select: { linkId: true, article: true },
    });
    const texts = new Map<string, ReaderText>();
    for (const copy of copies) {
      const article = parseStoredArticle(copy.article);
      // Only the segments are read: no SHA-256 on a list page.
      if (article !== null) texts.set(copy.linkId, readerArticleText(article, { hash: false }));
    }
    for (const row of rows) {
      const text = texts.get(row.linkId);
      numbers.set(row.id, text === undefined ? null : highlightBlockNumber(text, row.startOffset));
    }
    return numbers;
  }
}
