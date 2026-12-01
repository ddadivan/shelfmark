import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  HIGHLIGHT_ERROR_MESSAGE,
  HIGHLIGHT_ORIGIN,
  LINK_SHARE_ERROR_MESSAGE,
  LINK_SHARE_LIMIT,
  type AuthUser,
  type LinkShareResponse,
  type UpdateLinkShareRequest,
} from '@shelfmark/contracts';
import { hasPrismaCode } from '../../common/prisma/has-prisma-code';
import { PRISMA_ERROR_CODE } from '../../common/prisma/prisma-error-code.const';
import type { Prisma } from '../../generated/prisma/client';
import { requireLiveLink } from '../../links/link-ownership';
import { PrismaService } from '../../prisma/prisma.service';
import { generateShareToken } from '../generate-share-token';
import { withTokenRetry } from '../with-token-retry';
import { LINK_SHARE_LOCK_PREFIX } from './models/link-share-lock-prefix.const';
import type { LinkShareRow } from './models/link-share-row.interface';
import { toLinkShareResponse } from './to-link-share-response';

const SHARE_SELECT = {
  id: true,
  token: true,
  showNotes: true,
  showName: true,
  showDigest: true,
  updatedAt: true,
} as const;

/** Reading order of the picks, like the Notebook: anchored by position, orphaned ones last. */
const READING_ORDER: Prisma.LinkShareHighlightOrderByWithRelationInput[] = [
  { highlight: { anchored: 'desc' } },
  { highlight: { startOffset: 'asc' } },
  { highlightId: 'asc' },
];

/**
 * The owner side of an article's public highlights page (ADR 0063 section 4): read, create or
 * change, and stop the one share of a link of the session user. Every query filters by that user;
 * a foreign, missing or (for reads and writes) trashed link is the links 404. A share can only pick
 * the owner's own highlights of that link (the composite FKs say so as well). The token is made once
 * and never changes while the row lives; stopping deletes the row, so the token never returns.
 * Nothing here logs ids, passages or tokens.
 */
@Injectable()
export class LinkSharesService {
  constructor(private readonly prisma: PrismaService) {}

  /** The share of a live link; `enabled: false` when there is none. */
  async get(userId: string, linkId: string): Promise<LinkShareResponse> {
    await requireLiveLink(this.prisma, userId, linkId, { select: { id: true } });
    const row = await this.prisma.linkShare.findFirst({
      where: { linkId, userId },
      select: SHARE_SELECT,
    });
    if (row === null) return toLinkShareResponse(null, []);
    return toLinkShareResponse(row, await this.pickedIds(this.prisma, row.id, userId));
  }

  /**
   * Creates the share with a new token, or changes the same row (token kept) and replaces its picks.
   * 404 for a foreign link or when any id is not an own highlight of this link; 409 at the cap.
   */
  async put(
    user: AuthUser,
    linkId: string,
    request: UpdateLinkShareRequest,
  ): Promise<LinkShareResponse> {
    if (user.isDemo) throw new ForbiddenException(LINK_SHARE_ERROR_MESSAGE.DemoUser);
    const userId = user.id;
    // The DTO already refuses repeats; this guards the count check below if the DTO ever changes.
    const ids = [...new Set(request.highlightIds)];
    try {
      return await withTokenRetry(() =>
        this.prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LINK_SHARE_LOCK_PREFIX + userId}, 0))`;
          await requireLiveLink(tx, userId, linkId, { select: { id: true } });
          const own = await tx.highlight.count({
            where: { id: { in: ids }, userId, linkId, origin: HIGHLIGHT_ORIGIN.Own },
          });
          if (own !== ids.length) throw new NotFoundException(HIGHLIGHT_ERROR_MESSAGE.NotFound);

          const settings = {
            showNotes: request.showNotes,
            showName: request.showName,
            showDigest: request.showDigest,
            updatedAt: new Date(),
          };
          const existing = await tx.linkShare.findFirst({
            where: { linkId, userId },
            select: { id: true },
          });
          let row: LinkShareRow;
          if (existing === null) {
            const total = await tx.linkShare.count({ where: { userId } });
            if (total >= LINK_SHARE_LIMIT.PerUserMax) {
              throw new ConflictException(LINK_SHARE_ERROR_MESSAGE.LimitReached);
            }
            row = await tx.linkShare.create({
              data: { userId, linkId, token: generateShareToken(), ...settings },
              select: SHARE_SELECT,
            });
          } else {
            row = await tx.linkShare.update({
              where: { id: existing.id },
              data: settings,
              select: SHARE_SELECT,
            });
            await tx.linkShareHighlight.deleteMany({ where: { shareId: row.id, userId } });
          }
          await tx.linkShareHighlight.createMany({
            data: ids.map((highlightId) => ({
              shareId: row.id,
              highlightId,
              userId,
              linkId,
              origin: HIGHLIGHT_ORIGIN.Own,
            })),
          });
          return toLinkShareResponse(row, await this.pickedIds(tx, row.id, userId));
        }),
      );
    } catch (error) {
      // A highlight removed between the check and the pick (the composite FK refuses the pick).
      if (hasPrismaCode(error, PRISMA_ERROR_CODE.ForeignKeyViolation)) {
        throw new NotFoundException(HIGHLIGHT_ERROR_MESSAGE.NotFound);
      }
      throw error;
    }
  }

  /**
   * Stops sharing (idempotent): the row and its picks go, the token can never come back. 404 only
   * for a foreign or missing link; a trashed link can still be stopped.
   */
  async remove(userId: string, linkId: string): Promise<void> {
    await requireLiveLink(
      this.prisma,
      userId,
      linkId,
      { select: { id: true } },
      { includeTrashed: true },
    );
    await this.prisma.linkShare.deleteMany({ where: { linkId, userId } });
  }

  private async pickedIds(
    db: Pick<Prisma.TransactionClient, 'linkShareHighlight'>,
    shareId: string,
    userId: string,
  ): Promise<string[]> {
    const picks = await db.linkShareHighlight.findMany({
      where: { shareId, userId },
      orderBy: READING_ORDER,
      select: { highlightId: true },
    });
    return picks.map((pick) => pick.highlightId);
  }
}
