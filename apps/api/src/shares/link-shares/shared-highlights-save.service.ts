import { Injectable, NotFoundException } from '@nestjs/common';
import {
  LINK_SAVE_SOURCE,
  LINK_SHARE_ERROR_MESSAGE,
  SHARE_TOKEN_PATTERN,
  type AuthUser,
  type SaveSharedHighlightsResponse,
} from '@shelfmark/contracts';
import type { AiRequestContext } from '../../ai/models/ai-request-context.interface';
import { LinksWriteService } from '../../links/links-write.service';
import { savedUrl } from '../../links/link-save-prefs';
import { normalizeLinkUrl } from '../../links/normalize-link-url';
import { PrismaService } from '../../prisma/prisma.service';
import { HighlightsService } from '../../reader/highlights/highlights.service';
import { firstName } from '../first-name';
import { sharedSaveKey } from './shared-save-key';

/**
 * Save to my shelf (ADR 0063 section 4): the recipient's copy of a shared page. The token is
 * resolved like the public page (shape first, one indexed lookup, the same 404 for every miss).
 * The link goes through the normal create path with source `shared` (Unsorted, rule tags only, AI
 * per the recipient's settings, link cap) unless the recipient already has the URL; then the
 * passages are added as received snapshots to that link (`HighlightsService.addReceived`). The
 * sender's name is copied only while the share shows it, the notes only while it shows them; the
 * ids of the sender's rows never reach the recipient. Revoking the share later changes nothing
 * here: what was saved is the recipient's. Logs carry counts only.
 */
@Injectable()
export class SharedHighlightsSaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: LinksWriteService,
    private readonly highlights: HighlightsService,
  ) {}

  async save(
    user: AuthUser,
    token: string,
    context: AiRequestContext = {},
  ): Promise<SaveSharedHighlightsResponse> {
    if (!SHARE_TOKEN_PATTERN.test(token)) {
      throw new NotFoundException(LINK_SHARE_ERROR_MESSAGE.NotFound);
    }
    const share = await this.prisma.linkShare.findUnique({
      where: { token, link: { deletedAt: null }, highlights: { some: {} } },
      select: {
        userId: true,
        linkId: true,
        showNotes: true,
        showName: true,
        user: { select: { name: true } },
        link: { select: { url: true } },
        highlights: {
          orderBy: [
            { highlight: { anchored: 'desc' } },
            { highlight: { startOffset: 'asc' } },
            { highlightId: 'asc' },
          ],
          select: {
            highlight: {
              select: {
                text: true,
                note: true,
                prefix: true,
                suffix: true,
                startOffset: true,
                endOffset: true,
                textHash: true,
              },
            },
          },
        },
      },
    });
    if (share === null) throw new NotFoundException(LINK_SHARE_ERROR_MESSAGE.NotFound);
    // The owner opening their own page: their highlights are already in their library.
    if (share.userId === user.id) return { linkId: share.linkId, created: false, added: 0 };

    const normalizedUrl = normalizeLinkUrl(savedUrl(share.link.url));
    const existing = await this.prisma.link.findFirst({
      where: { userId: user.id, normalizedUrl, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    let linkId: string;
    let created = false;
    if (existing === null) {
      const result = await this.links.create(
        user.id,
        { url: share.link.url, idempotencyKey: await this.freshKey(user.id, normalizedUrl) },
        { source: LINK_SAVE_SOURCE.Shared },
        user.isDemo,
        context,
      );
      linkId = result.link.id;
      created = result.created;
    } else {
      linkId = existing.id;
    }

    const name = share.showName ? firstName(share.user.name) : '';
    const added = await this.highlights.addReceived(
      user.id,
      linkId,
      share.highlights.map(({ highlight }) => ({
        ...highlight,
        note: share.showNotes ? highlight.note : null,
        fromName: name === '' ? null : name,
      })),
      user.isDemo,
    );
    return { linkId, created, added };
  }

  /**
   * The dedupe key of this address for the recipient: parallel saves of one page share it and end
   * in one link. A key held by a link that was trashed meanwhile, or whose address was edited, is
   * salted with that link's id, again for each further one, so saving after any number of deletes
   * makes a new link.
   */
  private async freshKey(userId: string, normalizedUrl: string): Promise<string> {
    let salt = '';
    for (;;) {
      const key = sharedSaveKey(userId, normalizedUrl, salt);
      const holder = await this.prisma.link.findFirst({
        where: { userId, idempotencyKey: key },
        select: { id: true, deletedAt: true, normalizedUrl: true },
      });
      if (
        holder === null ||
        (holder.deletedAt === null && holder.normalizedUrl === normalizedUrl)
      ) {
        return key;
      }
      salt = holder.id;
    }
  }
}
