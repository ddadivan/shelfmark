import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DIGEST_KIND,
  LINK_ERROR_MESSAGE,
  type LinkDigest,
  type PutLinkDigestRequest,
} from '@shelfmark/contracts';
import { DIGEST_ERROR_MESSAGE } from './models/digest-error-message.const';
import type { LinkDigestWriteRow } from './models/link-digest-write-row.interface';
import { requireLiveLink } from '../../links/link-ownership';
import { PrismaService } from '../../prisma/prisma.service';
import { toDigestKind, toDigestPoints, toDigestSource, toLinkDigest } from './to-link-digest';

/**
 * The Digest of a link (ADR 0063 section 3, Notebook › Digest): one row per link. Every query
 * filters by the session `userId` and a foreign, missing or trashed link is a 404 (a link without a
 * Digest reads as `null`). `quoteIds` are filtered against the user's live highlights of the link
 * on every read and on write, so a removed highlight leaves the Digest at once. Logs: none (no text
 * leaves the database through a log line).
 */
@Injectable()
export class LinkDigestService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string, linkId: string): Promise<LinkDigest | null> {
    await requireLiveLink(this.prisma, userId, linkId, { select: { id: true } });
    const row = await this.prisma.linkDigest.findFirst({ where: { linkId, userId } });
    if (row === null) return null;
    return toLinkDigest(row, await this.liveQuoteIds(userId, linkId, row.quoteIds));
  }

  /** Stores or replaces the Digest; points trimmed (blank ones dropped), the goal kept only for `goal`. */
  async put(userId: string, linkId: string, request: PutLinkDigestRequest): Promise<LinkDigest> {
    await requireLiveLink(this.prisma, userId, linkId, { select: { id: true } });
    const points = request.points.map((point) => point.trim()).filter((point) => point !== '');
    const goal = request.kind === DIGEST_KIND.Goal ? request.goal.replace(/\s+/gu, ' ').trim() : '';
    const quoteIds = await this.liveQuoteIds(userId, linkId, request.quoteIds);
    if (points.length === 0) throw new BadRequestException(DIGEST_ERROR_MESSAGE.NoPoints);
    // One statement; the conflict branch only touches a row of the same user (the composite FK
    // already pins the row to the link's owner), so `user_id` is part of the write, never assumed.
    const rows = await this.prisma.$queryRaw<LinkDigestWriteRow[]>`
      INSERT INTO link_digests (link_id, user_id, kind, goal, points, quote_ids, source, updated_at)
      VALUES (${linkId}::uuid, ${userId}::uuid, ${request.kind}, ${goal},
              ${JSON.stringify(points)}::jsonb, ${quoteIds}::uuid[], ${request.source}, now())
      ON CONFLICT (link_id) DO UPDATE
        SET kind = EXCLUDED.kind, goal = EXCLUDED.goal, points = EXCLUDED.points,
            quote_ids = EXCLUDED.quote_ids, source = EXCLUDED.source, updated_at = now()
        WHERE link_digests.user_id = EXCLUDED.user_id
      RETURNING kind, goal, points, source, updated_at AS "updatedAt"`;
    const row = rows[0];
    if (row === undefined) throw new NotFoundException(LINK_ERROR_MESSAGE.NotFound);
    return {
      kind: toDigestKind(row.kind),
      goal: row.goal,
      points: toDigestPoints(row.points),
      quoteIds,
      source: toDigestSource(row.source),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Removes the Digest (idempotent). */
  async remove(userId: string, linkId: string): Promise<void> {
    await requireLiveLink(this.prisma, userId, linkId, { select: { id: true } });
    await this.prisma.linkDigest.deleteMany({ where: { linkId, userId } });
  }

  /** The ids that are the user's own highlights of this link now, in the order given. */
  private async liveQuoteIds(
    userId: string,
    linkId: string,
    ids: readonly string[],
  ): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.highlight.findMany({
      where: { userId, linkId, id: { in: [...ids] } },
      select: { id: true },
    });
    const live = new Set(rows.map((row) => row.id));
    return ids.filter((id) => live.has(id));
  }
}
