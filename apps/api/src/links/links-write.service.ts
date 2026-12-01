import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  deriveLinkKind,
  LINK_ERROR_MESSAGE,
  LINK_LIMIT,
  linkSiteKey,
  linkTitleSortKey,
  type CreateLinkRequest,
  type LinkResponse,
  type OpenLinkResponse,
  SUMMARY_SOURCE,
  type UpdateLinkRequest,
} from '@shelfmark/contracts';
import { AiEmbedService } from '../ai/embeddings/ai-embed.service';
import { markEmbeddingsStale } from '../ai/embeddings/mark-embeddings-stale';
import { AiLinkHooksService } from '../ai/link-hooks/ai-link-hooks.service';
import type { AiRequestContext } from '../ai/models/ai-request-context.interface';
import { FoldersService } from '../folders/folders.service';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TagsService } from '../tags/tags.service';
import { LinkCreateService } from './create/link-create.service';
import type { LinkCreateOptions } from './create/models/link-create-options.interface';
import { requireLiveLink } from './link-ownership';
import { savedUrl } from './link-save-prefs';
import { mapVanishedLinkError } from './map-vanished-link-error';
import type { CreateLinkResult } from './models/create-link-result.interface';
import type { LinkDbClient } from './models/link-db-client.type';
import { LINK_INCLUDE } from './models/link-include.const';
import { normalizeLinkUrl } from './normalize-link-url';
import { noteOrNull } from './note-or-null';
import { toLinkResponse } from './to-link-response';
import { loadHighlightSummaries } from './link-highlight-summaries';
import { assertTagNamesFit } from './validation/assert-tag-names-fit';

/**
 * Writes of the links API. Locks are always taken in the order `folders:` then `tags:` (ADR 0033);
 * the page fetch of a create runs before the transaction, never inside it.
 */
@Injectable()
export class LinksWriteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly folders: FoldersService,
    private readonly tags: TagsService,
    private readonly creator: LinkCreateService,
    private readonly aiHooks: AiLinkHooksService,
    private readonly aiEmbed: AiEmbedService,
  ) {}

  /**
   * `options.source` is where the save came from (rules, AI and folder follow `linkSavePolicy`).
   * `isDemo` comes from the session (never the request): demo sandboxes have a lower link cap.
   * `context` carries what the AI step needs from the request (the summary language fallback).
   */
  create(
    userId: string,
    request: CreateLinkRequest,
    options: LinkCreateOptions,
    isDemo = false,
    context: AiRequestContext = {},
  ): Promise<CreateLinkResult> {
    return this.creator.create(userId, request, options, isDemo, context);
  }

  /**
   * `context` carries what a re-enqueued AI job needs from the request (a new URL asks AI again
   * unless the summary is the user's own).
   */
  async update(
    userId: string,
    id: string,
    sent: UpdateLinkRequest,
    context: AiRequestContext = {},
  ): Promise<LinkResponse> {
    // A new address is stored like a new link's: without tracking parameters (#284, #315).
    const request: UpdateLinkRequest =
      sent.url === undefined ? sent : { ...sent, url: savedUrl(sent.url) };
    const data = this.updateData(request);
    assertTagNamesFit(request.tags);
    // `folders:` first whenever the job rows or tags may be touched: AI's apply takes `folders:` →
    // job row → `tags:`, so a tag or address edit queues behind it instead of deadlocking on the
    // link row and the tags lock in the opposite order (ADR 0049).
    const needsLock =
      typeof request.folderId === 'string' ||
      request.pinnedInFolder === true ||
      request.tags !== undefined ||
      request.url !== undefined;
    let aiJobIds: string[] = [];
    let aiSuperseded = 0;
    let response: LinkResponse;
    // What search by meaning embeds (title, note, tags, summary) changed: the vector goes stale.
    const embeddedChanged =
      request.title !== undefined ||
      request.note !== undefined ||
      request.tags !== undefined ||
      request.summary !== undefined;
    try {
      response = await this.prisma.$transaction(async (tx) => {
        if (needsLock) await this.folders.lockTree(tx, userId);
        if (typeof request.folderId === 'string') {
          await this.folders.requireOwned(tx, userId, request.folderId);
        }
        const current = await requireLiveLink(tx, userId, id, {
          select: {
            id: true,
            normalizedUrl: true,
            folderId: true,
            pinnedInFolderAt: true,
            tags: { select: { tag: { select: { name: true } } } },
          },
        });
        await this.applyFolderPin(tx, userId, current, request, data);
        // Only a really different page invalidates the captured images and the source hints (the
        // same URL written differently keeps them); the card then falls back to the site letter.
        const newPage =
          data.normalizedUrl !== undefined && data.normalizedUrl !== current.normalizedUrl;
        if (newPage) {
          await tx.linkImage.deleteMany({ where: { linkId: id, userId } });
          // Reader: the stored article and the reading progress belong to the old page.
          await tx.linkReaderArticle.deleteMany({ where: { linkId: id, userId } });
          // The public share names the old page; highlights stay and re-anchor on the next copy.
          await tx.linkShare.deleteMany({ where: { linkId: id, userId } });
          await tx.readingProgress.deleteMany({ where: { linkId: id, userId } });
          data.faviconSourceUrl = null;
          data.imageSourceUrl = null;
          // Pending: the first image request for the new page re-captures lazily (ADR 0027 note).
          data.captureAttemptedAt = null;
          // Another page: its kind follows the new host unless the same request sets one (ADR 0038).
          if (request.kind === undefined && request.url !== undefined) {
            data.kind = deriveLinkKind(request.url);
            // The host decides again, so AI may refine an `other` once more (ADR 0057).
            data.kindByUser = false;
          }
        }
        // Job rows after `folders:` and before `tags:` (ADR 0049 lock order).
        aiSuperseded = await this.aiHooks.beforeUpdate(tx, userId, id, newPage);

        if (request.tags !== undefined) {
          // Held until commit, so a merge or a concurrent tag write cannot interleave with the swap.
          await this.tags.lockUserTags(tx, userId);
          const tagIds = await this.tags.resolveNames(userId, request.tags, tx);
          await tx.linkTag.deleteMany({ where: { linkId: id } });
          await tx.linkTag.createMany({ data: tagIds.map((tagId) => ({ linkId: id, tagId })) });
        }
        if (embeddedChanged) await markEmbeddingsStale(tx, userId, { linkIds: [id] });
        const touched = Object.keys(data).length > 0 || request.tags !== undefined;
        let row = await tx.link.update({
          where: { id, userId, deletedAt: null },
          data: touched ? { ...data, updatedAt: new Date() } : data,
          include: LINK_INCLUDE,
        });
        // AI (#390, ADR 0049): settle the suggestion marks; a new page asks AI again.
        const ai = await this.aiHooks.afterUpdate(
          tx,
          userId,
          {
            linkId: id,
            folderSent: request.folderId !== undefined,
            tagsSent: request.tags !== undefined,
            folderBefore: current.folderId,
            folderAfter: row.folderId,
            tagsBefore: current.tags.map((entry) => entry.tag.name),
            tagsAfter: row.tags.map((entry) => entry.tag.name),
            newPage,
            summarySource: row.summarySource,
          },
          context,
        );
        aiJobIds = ai.jobIds;
        if (ai.touched) {
          row = await tx.link.findFirstOrThrow({ where: { id, userId }, include: LINK_INCLUDE });
        }
        const summaries = await loadHighlightSummaries(tx, userId, [row.id]);
        return toLinkResponse(row, summaries.get(row.id) ?? null);
      });
    } catch (error) {
      throw mapVanishedLinkError(error);
    }
    await this.aiHooks.afterCommit(userId, aiJobIds, aiSuperseded);
    if (embeddedChanged && aiJobIds.length === 0) await this.aiEmbed.kick(userId);
    return response;
  }

  /**
   * Records an open without touching `updatedAt` (an open is not an edit). While the user's
   * history is paused the statement still matches the link (so a foreign or missing one is a 404)
   * but keeps `last_opened_at`, and the answer says `recorded: false`. One statement, so a pause
   * that lands at the same time is either seen or not, never half.
   */
  async open(userId: string, id: string): Promise<OpenLinkResponse> {
    const touched = await this.prisma.$queryRaw<{ paused: boolean }[]>`
      UPDATE links AS l
      SET last_opened_at = CASE
        WHEN u.history_paused THEN l.last_opened_at
        ELSE date_trunc('milliseconds', now())
      END
      FROM users AS u
      WHERE u.id = l.user_id AND l.id = ${id}::uuid AND l.user_id = ${userId}::uuid
        AND l.deleted_at IS NULL
      RETURNING u.history_paused AS paused`;
    const result = touched[0];
    if (!result) throw new NotFoundException(LINK_ERROR_MESSAGE.NotFound);
    const row = await requireLiveLink(this.prisma, userId, id, { include: LINK_INCLUDE });
    const summaries = await loadHighlightSummaries(this.prisma, userId, [row.id]);
    return { ...toLinkResponse(row, summaries.get(row.id) ?? null), recorded: !result.paused };
  }

  /** Drops one link from the history (`last_opened_at` to NULL, `updated_at` untouched); idempotent. */
  async removeFromHistory(userId: string, id: string): Promise<void> {
    const touched = await this.prisma.$executeRaw`
      UPDATE links SET last_opened_at = NULL
      WHERE id = ${id}::uuid AND user_id = ${userId}::uuid AND deleted_at IS NULL`;
    if (touched === 0) throw new NotFoundException(LINK_ERROR_MESSAGE.NotFound);
  }

  /**
   * Clears the history of the user: only the own links are touched. Trashed links are cleared too
   * on purpose, so a restored link does not reappear in the history.
   */
  async clearHistory(userId: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE links SET last_opened_at = NULL
      WHERE user_id = ${userId}::uuid AND last_opened_at IS NOT NULL`;
  }

  /** Moves the link to Trash (ADR 0036): sets `deleted_at`; the row, tags and images stay. */
  async remove(userId: string, id: string): Promise<void> {
    // Plain SQL so `updated_at` stays: moving to Trash is not an edit.
    const deletedAt = new Date();
    const touched = await this.prisma.$executeRaw`
      UPDATE links SET deleted_at = ${deletedAt}, pinned_position = NULL, pinned_in_folder_at = NULL
      WHERE id = ${id}::uuid AND user_id = ${userId}::uuid AND deleted_at IS NULL`;
    if (touched === 0) throw new NotFoundException(LINK_ERROR_MESSAGE.NotFound);
  }

  /**
   * Pin to the top of the folder: pinning needs a folder and room (`PinnedInFolderMax`, counted under
   * the folders lock); a move to another folder unpins; an explicit `false` unpins.
   */
  private async applyFolderPin(
    tx: LinkDbClient,
    userId: string,
    current: { id: string; folderId: string | null; pinnedInFolderAt: Date | null },
    request: UpdateLinkRequest,
    data: Prisma.LinkUncheckedUpdateInput,
  ): Promise<void> {
    const targetFolder = request.folderId === undefined ? current.folderId : request.folderId;
    if (request.pinnedInFolder === true) {
      if (targetFolder === null) throw new BadRequestException(LINK_ERROR_MESSAGE.PinNeedsFolder);
      const moved = targetFolder !== current.folderId;
      if (current.pinnedInFolderAt !== null && !moved) return;
      const count = await tx.link.count({
        where: { userId, deletedAt: null, folderId: targetFolder, pinnedInFolderAt: { not: null } },
      });
      if (count >= LINK_LIMIT.PinnedInFolderMax) {
        throw new ConflictException(LINK_ERROR_MESSAGE.PinnedInFolderLimit);
      }
      data.pinnedInFolderAt = new Date();
    } else if (
      request.pinnedInFolder === false ||
      (request.folderId !== undefined && request.folderId !== current.folderId)
    ) {
      if (current.pinnedInFolderAt !== null) data.pinnedInFolderAt = null;
    }
  }

  /** The columns a PATCH changes; absent fields stay untouched. */
  private updateData(request: UpdateLinkRequest): Prisma.LinkUncheckedUpdateInput {
    const data: Prisma.LinkUncheckedUpdateInput = {};
    if (request.url !== undefined) {
      data.url = request.url;
      data.normalizedUrl = normalizeLinkUrl(request.url);
      data.host = linkSiteKey(request.url);
    }
    if (request.title !== undefined) {
      data.title = request.title;
      data.titleSortKey = linkTitleSortKey(request.title);
    }
    if (request.note !== undefined) data.note = noteOrNull(request.note);
    if (request.folderId !== undefined) data.folderId = request.folderId;
    if (request.isFavorite !== undefined) data.isFavorite = request.isFavorite;
    if (request.kind !== undefined) {
      data.kind = request.kind;
      // The user's choice: AI never changes the kind of this link again (#535, ADR 0057).
      data.kindByUser = true;
    }
    if (request.summary !== undefined) {
      // Any text is the user's; null or blank clears it, so AI may write one again.
      const summary = request.summary?.trim() ?? '';
      data.summary = summary === '' ? null : summary;
      data.summarySource = summary === '' ? null : SUMMARY_SOURCE.User;
    }
    return data;
  }
}
