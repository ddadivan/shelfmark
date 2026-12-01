import { Injectable, NotFoundException } from '@nestjs/common';
import {
  LINK_IMAGE_KIND,
  LINK_SHARE_ERROR_MESSAGE,
  SHARE_ENDPOINT,
  SHARE_TOKEN_PATTERN,
  type PublicHighlightsResponse,
} from '@shelfmark/contracts';
import type { Prisma } from '../../generated/prisma/client';
import type { StoredLinkImage } from '../../links/images/models/stored-link-image.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { firstName } from '../first-name';
import { toPublicDigest } from './to-public-digest';

/** A live share: its link is not in Trash and at least one picked highlight is left. */
function liveShare(token: string): Prisma.LinkShareWhereUniqueInput {
  return { token, link: { deletedAt: null }, highlights: { some: {} } };
}

/**
 * The anonymous side of shared highlights (ADR 0063 section 4). A token is shape-checked first (no
 * query for garbage) and resolved with one lookup for the share (an indexed equality on `link_shares.token`, its relations loaded with it); a
 * missing, malformed or revoked token, a trashed link and a share with no live pick are the same
 * 404. Only an allow-list leaves this service: the owner's first name while "Show my name" is on,
 * the link's title, URL, host, reading minutes and favicon path, the picked passages in reading
 * order (notes only while "Show my notes" is on) and the Digest only while "Show my digest" is on.
 * Never the article copy, ids, tags, folder, e-mail or other highlights; nothing is logged.
 */
@Injectable()
export class PublicHighlightsService {
  constructor(private readonly prisma: PrismaService) {}

  async page(token: string): Promise<PublicHighlightsResponse> {
    this.requireShape(token);
    const share = await this.prisma.linkShare.findUnique({
      where: liveShare(token),
      select: {
        userId: true,
        linkId: true,
        showNotes: true,
        showName: true,
        showDigest: true,
        updatedAt: true,
        user: { select: { name: true } },
        link: {
          select: {
            title: true,
            url: true,
            host: true,
            images: { where: { kind: LINK_IMAGE_KIND.Favicon }, select: { sha256: true } },
          },
        },
        highlights: {
          orderBy: [
            { highlight: { anchored: 'desc' } },
            { highlight: { startOffset: 'asc' } },
            { highlightId: 'asc' },
          ],
          select: { highlight: { select: { text: true, note: true } } },
        },
      },
    });
    if (share === null) throw new NotFoundException(LINK_SHARE_ERROR_MESSAGE.NotFound);

    const [minutes, digest] = await Promise.all([
      this.minutes(share.userId, share.linkId),
      share.showDigest ? this.digest(share.userId, share.linkId) : Promise.resolve(null),
    ]);
    const name = share.showName ? firstName(share.user.name) : '';
    return {
      sharedBy: name === '' ? null : name,
      updatedAt: share.updatedAt.toISOString(),
      link: {
        title: share.link.title,
        url: share.link.url,
        host: share.link.host,
        minutes,
        faviconPath:
          share.link.images.length > 0
            ? SHARE_ENDPOINT.PublicHighlightsFavicon.replace(':token', token)
            : null,
      },
      items: share.highlights.map(({ highlight }) => ({
        text: highlight.text,
        note: share.showNotes ? highlight.note : null,
      })),
      digest,
    };
  }

  /** The captured favicon of the shared article; every miss is the page's 404. */
  async favicon(token: string): Promise<StoredLinkImage> {
    this.requireShape(token);
    const share = await this.prisma.linkShare.findUnique({
      where: liveShare(token),
      select: { userId: true, linkId: true },
    });
    if (share === null) throw new NotFoundException(LINK_SHARE_ERROR_MESSAGE.NotFound);
    const row = await this.prisma.linkImage.findFirst({
      where: { linkId: share.linkId, userId: share.userId, kind: LINK_IMAGE_KIND.Favicon },
      select: { contentType: true, bytes: true, sha256: true },
    });
    if (row === null) throw new NotFoundException(LINK_SHARE_ERROR_MESSAGE.NotFound);
    return { contentType: row.contentType, bytes: Buffer.from(row.bytes), sha256: row.sha256 };
  }

  private requireShape(token: string): void {
    if (!SHARE_TOKEN_PATTERN.test(token)) {
      throw new NotFoundException(LINK_SHARE_ERROR_MESSAGE.NotFound);
    }
  }

  /** Reading minutes of the stored copy, read from the JSON without loading the article. */
  private async minutes(userId: string, linkId: string): Promise<number | null> {
    const rows = await this.prisma.$queryRaw<{ minutes: number | null }[]>`
      SELECT CASE
               WHEN failed THEN NULL
               WHEN jsonb_typeof(article -> 'minutes') = 'number'
                 THEN floor((article ->> 'minutes')::numeric)::int
             END AS minutes
        FROM link_reader_articles
       WHERE link_id = ${linkId}::uuid AND user_id = ${userId}::uuid`;
    const minutes = rows[0]?.minutes ?? null;
    return minutes !== null && minutes >= 1 ? minutes : null;
  }

  private async digest(userId: string, linkId: string) {
    const row = await this.prisma.linkDigest.findFirst({
      where: { linkId, userId },
      select: { kind: true, goal: true, points: true },
    });
    return row === null ? null : toPublicDigest(row);
  }
}
