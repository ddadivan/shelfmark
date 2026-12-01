import { Injectable } from '@nestjs/common';
import { DIGEST_KIND, type LinkDigest, type PutLinkDigestRequest } from '@shelfmark/contracts';
import { requireLiveLink } from '../../links/link-ownership';
import { PrismaService } from '../../prisma/prisma.service';
import { toLinkDigest } from './to-link-digest';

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
    const data = { kind: request.kind, goal, points, quoteIds, source: request.source };
    const row = await this.prisma.linkDigest.upsert({
      where: { linkId },
      create: { linkId, userId, ...data },
      update: { ...data, updatedAt: new Date() },
    });
    return toLinkDigest(row, quoteIds);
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
