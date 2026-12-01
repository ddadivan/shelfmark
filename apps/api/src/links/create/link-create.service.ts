import { Injectable, Logger } from '@nestjs/common';
import {
  type CreateLinkRequest,
  LINK_SAVE_SOURCE,
  type LinkResponse,
  SUMMARY_SOURCE,
} from '@shelfmark/contracts';
import { deriveLinkKind } from '@shelfmark/contracts';
import { AiEmbedService } from '../../ai/embeddings/ai-embed.service';
import { AiJobsService } from '../../ai/jobs/ai-jobs.service';
import type { AiRequestContext } from '../../ai/models/ai-request-context.interface';
import { REQUEST_TIMEOUT_MS } from '../../common/interceptors/models/request-timeout.const';
import { hasPrismaCode } from '../../common/prisma/has-prisma-code';
import { PRISMA_ERROR_CODE } from '../../common/prisma/prisma-error-code.const';
import { FoldersService } from '../../folders/folders.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RulesService } from '../../rules/rules.service';
import { TagsService } from '../../tags/tags.service';
import { buildLinkDerivedColumns } from '../build-link-derived-columns';
import type { LinkCreateOptions } from './models/link-create-options.interface';
import type { CaptureSources } from '../images/models/capture-sources.interface';
import { LinkImageCaptureService } from '../images/link-image-capture.service';
import { assertLinkQuotaFits } from '../link-quota';
import { linkSavePolicy, narrowPolicy, policyMatcher } from '../save/link-save-policy';
import { LINK_SAVE_RULES } from '../save/models/link-save-rules.const';
import { LINK_SAVE_FOLDER } from '../save/models/link-save-folder.const';
import { LinkPreviewService } from '../link-preview.service';
import { readLinkSavePrefs, savedUrl } from '../link-save-prefs';
import { mapVanishedLinkError } from '../map-vanished-link-error';
import type { CreateLinkResult } from '../models/create-link-result.interface';
import type { LinkDbClient } from '../models/link-db-client.type';
import { LINK_INCLUDE } from '../models/link-include.const';
import { normalizeLinkUrl } from '../normalize-link-url';
import { noteOrNull } from '../note-or-null';
import { titleOrUrl } from '../title-or-url';
import { loadHighlightSummaries } from '../link-highlight-summaries';
import { toLinkResponse } from '../to-link-response';
import { assertTagNamesFit } from '../validation/assert-tag-names-fit';

/** Time of the request kept free for the response after a capture. */
const CREATE_RESPONSE_MARGIN_MS = 1_000;

/** A summary the user wrote in Add link: theirs, so AI never replaces it; blank is no summary. */
function userSummary(summary: string | null | undefined): {
  summary?: string;
  summarySource?: string;
} {
  const text = summary?.trim() ?? '';
  return text === '' ? {} : { summary: text, summarySource: SUMMARY_SOURCE.User };
}

/**
 * The create path shared by `POST /api/links` and the MCP `save_link` tool: URL rules, Settings ›
 * Library preferences, the SSRF-safe page preview, domain rules, quota, tags, AI hooks and the image
 * capture. Locks are taken in the order `folders:` then `tags:` (ADR 0033); the page fetch runs before
 * the transaction, never inside it.
 */
@Injectable()
export class LinkCreateService {
  private readonly logger = new Logger(LinkCreateService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly folders: FoldersService,
    private readonly tags: TagsService,
    private readonly previews: LinkPreviewService,
    private readonly images: LinkImageCaptureService,
    private readonly rules: RulesService,
    private readonly aiJobs: AiJobsService,
    private readonly aiEmbed: AiEmbedService,
  ) {}

  /**
   * `options.source` says where the save came from and so what it may do on its own
   * (`linkSavePolicy`: rules, AI, folder). `isDemo` comes from the session (never the request):
   * demo sandboxes have a lower link cap. `context` carries what the AI step needs from the request
   * (the summary language fallback).
   */
  async create(
    userId: string,
    request: CreateLinkRequest,
    options: LinkCreateOptions,
    isDemo = false,
    context: AiRequestContext = {},
  ): Promise<CreateLinkResult> {
    const startedAt = Date.now();
    const policy = narrowPolicy(linkSavePolicy(options.source), request);
    const folderId = policy.folder === LINK_SAVE_FOLDER.Request ? request.folderId : undefined;
    const savedVia = options.source === LINK_SAVE_SOURCE.Mcp ? (options.savedVia ?? null) : null;
    normalizeLinkUrl(request.url);
    assertTagNamesFit(request.tags);
    const key = request.idempotencyKey;
    if (key !== undefined) {
      // Cheap replay check first: a retry must not fetch the page again.
      const replay = await this.findByKey(this.prisma, userId, key);
      if (replay) return { link: replay, created: false };
    }
    // Settings › Library (#284): the address without tracking parameters, and no page fetch or
    // image capture at all when "Fetch titles and previews" is off (the client hints are ignored).
    const prefs = await readLinkSavePrefs(this.prisma, userId);
    const url = savedUrl(request.url);
    const normalizedUrl = normalizeLinkUrl(url);

    let title = request.title;
    // The client's kind (from its preview or the user) wins; else the page fetched below, else the host.
    let kind = request.kind ?? deriveLinkKind(url);
    let faviconSourceUrl = prefs.fetchPreviews ? (request.faviconUrl ?? null) : null;
    let imageSourceUrl = prefs.fetchPreviews ? (request.imageUrl ?? null) : null;
    if (title === undefined && !prefs.fetchPreviews) {
      title = titleOrUrl('', url);
    } else if (title === undefined) {
      // Cheap unlocked checks first, so a request that must fail anyway never costs a page fetch
      // (up to 6 s). The locked checks in the transaction stay authoritative.
      await this.precheck(userId, folderId, isDemo);
      const { preview, fetched } = await this.previews.load(url);
      title = titleOrUrl(preview.title, url);
      if (request.kind === undefined) kind = preview.kind;
      if (fetched) {
        faviconSourceUrl ??= preview.faviconUrl;
        imageSourceUrl ??= preview.imageUrl;
      }
    }
    const finalTitle = title;

    let result: CreateLinkResult;
    let aiJobIds: string[] = [];
    try {
      result = await this.prisma.$transaction(async (tx) => {
        // Folder lock first: it serializes this insert against folder moves and deletes and makes the
        // per-user count below exact. Tags are locked inside `resolveNames`, after it.
        await this.folders.lockTree(tx, userId);
        if (key !== undefined) {
          const replay = await this.findByKey(tx, userId, key);
          if (replay) return { link: replay, created: false };
        }
        // The draft job row is locked after `folders:` and before `tags:` (ADR 0049 point 4).
        // A draft is only picked up where AI may run (`policy.ai`); otherwise it is ignored.
        const draft =
          request.aiDraftId === undefined || !policy.ai
            ? null
            : await this.aiJobs.lockDraft(tx, userId, request.aiDraftId);
        if (folderId !== undefined) {
          await this.folders.requireOwned(tx, userId, folderId);
        }
        await assertLinkQuotaFits(tx, userId, 1, isDemo, 'single');
        // Domain rules (#398) fill what the save left open; read under the folders lock, so the
        // rule's folder is live now. An explicit folder or tag list always wins; the policy decides
        // how much of a rule applies (tags only for a shared copy).
        const rule =
          policy.rules === LINK_SAVE_RULES.Off
            ? null
            : policyMatcher(await this.rules.matcher(tx, userId), policy)(url);
        const tagNames = request.tags?.length ? request.tags : (rule?.tags ?? []);
        const tagIds = await this.tags.resolveNames(userId, tagNames, tx);
        const row = await tx.link.create({
          data: {
            userId,
            folderId: folderId ?? rule?.folderId ?? null,
            url,
            title: finalTitle,
            ...buildLinkDerivedColumns(url, finalTitle, { normalizedUrl, kind }),
            note: noteOrNull(request.note),
            ...userSummary(request.summary),
            faviconSourceUrl,
            imageSourceUrl,
            idempotencyKey: key ?? null,
            savedVia,
            tags: { create: tagIds.map((tagId) => ({ tagId })) },
          },
          include: LINK_INCLUDE,
        });
        // AI (ADR 0049): attach the draft or enqueue a job; nothing while AI is off.
        const ai = !policy.ai
          ? { jobIds: [], touched: false }
          : await this.aiJobs.afterCreate(
              tx,
              userId,
              {
                linkId: row.id,
                // Unsorted by policy (a shared copy): Automatic folder mode never files it.
                folderSet: row.folderId !== null || policy.folder === LINK_SAVE_FOLDER.Unsorted,
                tagsSet: tagIds.length > 0,
                // `summary: null`: the user cleared AI's text; no AI summary for this save (#507).
                summaryDeclined: request.summary === null,
              },
              draft,
              context,
            );
        aiJobIds = ai.jobIds;
        const saved = ai.touched
          ? await tx.link.findFirstOrThrow({ where: { id: row.id, userId }, include: LINK_INCLUDE })
          : row;
        // A brand-new link has no highlights.
        return { link: toLinkResponse(saved, null), created: true };
      });
    } catch (error) {
      if (key !== undefined && hasPrismaCode(error, PRISMA_ERROR_CODE.UniqueViolation)) {
        // A concurrent request with the same key won: answer with its link.
        const replay = await this.findByKey(this.prisma, userId, key);
        if (replay) return { link: replay, created: false };
      }
      throw mapVanishedLinkError(error);
    }
    // After the commit and outside any transaction: the remote fetches must never hold a lock.
    // The link exists from here on, so none of these steps may fail the request (or make a caller
    // that counts saves give its slot back): each is best effort and logs without user text.
    const withImages = await this.bestEffort(
      'image capture',
      () => this.attachImages(userId, result, { faviconSourceUrl, imageSourceUrl }, startedAt),
      result,
    );
    await this.bestEffort(
      'AI start',
      () => {
        this.aiJobs.start(userId, aiJobIds);
        return Promise.resolve();
      },
      undefined,
    );
    // Search by meaning: a link without a job is embedded now; one with a job after its job.
    if (aiJobIds.length === 0) {
      await this.bestEffort('embed kick', () => this.aiEmbed.kick(userId), undefined);
    }
    return withImages;
  }

  /** Runs a post-commit step; a failure is logged (step name only, never the error text) and `fallback` returned. */
  private async bestEffort<T>(step: string, run: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await run();
    } catch {
      this.logger.warn(`Post-commit step failed after create: ${step}`);
      return fallback;
    }
  }

  /**
   * Best-effort image capture for a link this request just created (ADR 0027). It gets what is left
   * of the request budget; a failure leaves the link as it is, without images.
   */
  private async attachImages(
    userId: string,
    result: CreateLinkResult,
    sources: CaptureSources,
    startedAt: number,
  ): Promise<CreateLinkResult> {
    if (!result.created || (sources.faviconSourceUrl === null && sources.imageSourceUrl === null)) {
      return result;
    }
    const left = REQUEST_TIMEOUT_MS - CREATE_RESPONSE_MARGIN_MS - (Date.now() - startedAt);
    const stored = await this.images.capture(userId, result.link.id, sources, left);
    if (!stored) return result;
    const row = await this.prisma.link.findFirst({
      where: { id: result.link.id, userId, deletedAt: null },
      include: LINK_INCLUDE,
    });
    return row ? { link: toLinkResponse(row, null), created: true } : result;
  }

  /** Unlocked early rejection for a create that is about to fetch a page. */
  private async precheck(
    userId: string,
    folderId: string | undefined,
    isDemo: boolean,
  ): Promise<void> {
    if (folderId !== undefined) await this.folders.requireOwned(this.prisma, userId, folderId);
    await assertLinkQuotaFits(this.prisma, userId, 1, isDemo, 'single');
  }

  /**
   * Deliberately includes trashed links: the unique (user, key) index covers them, so a replay must
   * find the first link (as it is) instead of failing on the index.
   */
  private async findByKey(
    db: LinkDbClient,
    userId: string,
    key: string,
  ): Promise<LinkResponse | null> {
    const row = await db.link.findFirst({
      where: { userId, idempotencyKey: key },
      include: LINK_INCLUDE,
    });
    if (!row) return null;
    const summaries = await loadHighlightSummaries(db, userId, [row.id]);
    return toLinkResponse(row, summaries.get(row.id) ?? null);
  }
}
