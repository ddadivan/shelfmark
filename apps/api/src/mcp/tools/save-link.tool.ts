import { HttpException, Injectable, Logger } from '@nestjs/common';
import {
  LINK_ERROR_MESSAGE,
  LINK_LIMIT,
  LINK_SAVE_SOURCE,
  MCP_ERROR_MESSAGE,
  MCP_LIMIT,
  MCP_TOKEN_ACCESS,
  type McpSaveLinkArguments,
  TAG_LIMIT,
  hasControlChars,
  isStorableUrl,
  normalizeTagName,
  withDefaultScheme,
} from '@shelfmark/contracts';
import { LinkCreateService } from '../../links/create/link-create.service';
import type { CreateLinkResult } from '../../links/models/create-link-result.interface';
import { savedUrl } from '../../links/link-save-prefs';
import { normalizeLinkUrl } from '../../links/normalize-link-url';
import { PrismaService } from '../../prisma/prisma.service';
import { FOLDER_REF_KIND } from '../models/folder-ref-kind.const';
import { MCP_LINK_SCHEMA } from '../models/mcp-link-schema.const';
import { MCP_LINK_SELECT } from '../models/mcp-link-select.const';
import type { McpParseResult } from '../models/mcp-parse-result.type';
import type { McpPrincipal } from '../models/mcp-principal.interface';
import type { McpTool } from '../models/mcp-tool.interface';
import { MCP_TOOL_CALL_KIND } from '../models/mcp-tool-call-kind.const';
import type { McpToolDefinition } from '../models/mcp-tool-definition.interface';
import { MCP_TOOL_NAME } from '../models/mcp-tool-name.const';
import type { McpToolOutcome } from '../models/mcp-tool-outcome.type';
import { MCP_UNTRUSTED_CONTENT_NOTE } from '../models/mcp-untrusted-content-note.const';
import { MCP_WRITE_ANNOTATIONS } from '../models/mcp-write-annotations.const';
import { toMcpLink } from '../to-mcp-link';
import { McpUsageService } from '../usage/mcp-usage.service';
import { buildFolderTree, loadFolderPaths, loadFolderRows } from './folder-tree';
import { resolveFolderRef } from './resolve-folder-ref';
import { isKnownRefusalMessage } from './is-known-refusal-message';
import { saveDedupeKey } from './save-dedupe-key';
import { hasOnlyKeys, invalidArgs, validArgs } from './tool-args';

const KEYS = ['url', 'title', 'note', 'folder', 'tags'] as const;
const MINUTE_MS = 60_000;
/** The status below which an exception is a refusal the assistant can read (400 to 499). */
const SERVER_ERROR_FROM = 500;

/**
 * `save_link` (ADR 0054 amendment): saves one link for the token's owner through the normal create
 * path (`LinkCreateService`: URL rules, tracking parameters stripped, the SSRF-safe page preview,
 * domain rules, quota, tags). Only `save` tokens may call it (`McpToolRegistry`). The folder is
 * resolved among the owner's live folders only and never created; tags are created like in the app.
 * The same address inside `SaveDedupeMinutes` returns the first live link of it (saved by any token
 * or in the app) instead of a second one, and
 * the token has its own daily save cap (`McpUsageService.reserveSave`).
 */
@Injectable()
export class SaveLinkTool implements McpTool<McpSaveLinkArguments> {
  private readonly logger = new Logger(SaveLinkTool.name);

  readonly requiredAccess = MCP_TOKEN_ACCESS.Save;

  readonly definition: McpToolDefinition = {
    name: MCP_TOOL_NAME.SaveLink,
    title: 'Save link',
    description: `Save a web page to the user's library. Only the url is required; the title is read from the page when left out. Optionally a note, one existing folder (a path or unique name from list_folders; it is never created) and tags (new tags are created). Saving an address that already has a live link saved in the last ${MCP_LIMIT.SaveDedupeMinutes} minutes (by any token or in the app) returns that link instead of a duplicate. Up to ${MCP_LIMIT.SavesPerTokenPerDay} saves a day. ${MCP_UNTRUSTED_CONTENT_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          minLength: 1,
          maxLength: LINK_LIMIT.UrlMax,
          description: 'http(s) address',
        },
        title: { type: 'string', minLength: 1, maxLength: LINK_LIMIT.TitleMax },
        note: { type: 'string', maxLength: LINK_LIMIT.NoteMax },
        folder: { type: 'string', minLength: 1, maxLength: MCP_LIMIT.FolderRefMax },
        tags: {
          type: 'array',
          maxItems: LINK_LIMIT.TagsMax,
          items: { type: 'string', minLength: 1, maxLength: TAG_LIMIT.NameMax },
        },
      },
      required: ['url'],
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        created: {
          type: 'boolean',
          description:
            'false when the same address was saved moments ago and that link is returned',
        },
        link: MCP_LINK_SCHEMA,
      },
      required: ['created', 'link'],
      additionalProperties: false,
    },
    annotations: MCP_WRITE_ANNOTATIONS,
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly creator: LinkCreateService,
    private readonly usage: McpUsageService,
  ) {}

  parse(args: Record<string, unknown>): McpParseResult<McpSaveLinkArguments> {
    if (!hasOnlyKeys(args, KEYS)) return invalidArgs('Unknown argument');
    const { url, title, note, folder, tags } = args;
    if (typeof url !== 'string') return invalidArgs('url must be a string');
    const address = withDefaultScheme(url.trim());
    if (!isStorableUrl(address)) {
      return invalidArgs(
        `url must be an http(s) address of at most ${LINK_LIMIT.UrlMax} characters`,
      );
    }
    const parsed: McpSaveLinkArguments = { url: address };
    if (title !== undefined) {
      const text = typeof title === 'string' ? title.trim() : '';
      if (text.length === 0 || text.length > LINK_LIMIT.TitleMax || hasControlChars(text)) {
        return invalidArgs(`title must be 1 to ${LINK_LIMIT.TitleMax} characters of text`);
      }
      parsed.title = text;
    }
    if (note !== undefined) {
      if (
        typeof note !== 'string' ||
        note.length > LINK_LIMIT.NoteMax ||
        hasControlChars(note, true)
      ) {
        return invalidArgs(`note must be text of at most ${LINK_LIMIT.NoteMax} characters`);
      }
      parsed.note = note;
    }
    if (folder !== undefined) {
      const ref = typeof folder === 'string' ? folder.trim() : '';
      if (ref.length === 0 || ref.length > MCP_LIMIT.FolderRefMax || hasControlChars(ref)) {
        return invalidArgs(`folder must be 1 to ${MCP_LIMIT.FolderRefMax} characters`);
      }
      parsed.folder = ref;
    }
    if (tags !== undefined) {
      const names = this.parseTags(tags);
      if (names === null) {
        return invalidArgs(
          `tags must be at most ${LINK_LIMIT.TagsMax} names of 1 to ${TAG_LIMIT.NameMax} characters`,
        );
      }
      parsed.tags = names;
    }
    return validArgs(parsed);
  }

  async run(principal: McpPrincipal, args: McpSaveLinkArguments): Promise<McpToolOutcome> {
    const { userId, tokenId } = principal;
    let folderId: string | undefined;
    if (args.folder !== undefined) {
      const nodes = buildFolderTree(await loadFolderRows(this.prisma, userId));
      const match = resolveFolderRef(nodes, args.folder);
      if (match.kind === FOLDER_REF_KIND.Missing)
        return this.failed(MCP_ERROR_MESSAGE.FolderNotFound);
      if (match.kind === FOLDER_REF_KIND.Ambiguous) {
        return this.failed(MCP_ERROR_MESSAGE.FolderAmbiguous);
      }
      folderId = match.id;
    }

    const now = new Date();
    const windowMs = MCP_LIMIT.SaveDedupeMinutes * MINUTE_MS;
    let normalizedUrl: string;
    try {
      normalizedUrl = normalizeLinkUrl(savedUrl(args.url));
    } catch (error) {
      return this.refusal(error);
    }
    // The same address moments ago: that link, before anything is fetched or counted.
    const recent = await this.prisma.link.findFirst({
      where: {
        userId,
        normalizedUrl,
        deletedAt: null,
        createdAt: { gte: new Date(now.getTime() - windowMs) },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    if (recent) return this.answer(principal, recent.id, false);

    if (!(await this.usage.reserveSave(tokenId, now))) {
      return this.failed(MCP_ERROR_MESSAGE.SaveLimitReached);
    }
    // Two parallel calls straddling a bucket edge get different keys and can both create a link:
    // accepted (at most one duplicate).
    let idempotencyKey = await this.freshKey(userId, normalizedUrl, now, windowMs);
    for (let attempt = 0; ; attempt++) {
      let result: CreateLinkResult;
      try {
        result = await this.creator.create(
          userId,
          {
            url: args.url,
            ...(args.title === undefined ? {} : { title: args.title }),
            ...(args.note === undefined ? {} : { note: args.note }),
            ...(folderId === undefined ? {} : { folderId }),
            ...(args.tags === undefined ? {} : { tags: args.tags }),
            idempotencyKey,
          },
          { source: LINK_SAVE_SOURCE.Mcp, savedVia: principal.tokenName },
        );
      } catch (error) {
        // A throw after the commit leaves a saved link: keep the slot, answer it.
        const committed = await this.prisma.link.findFirst({
          where: { userId, idempotencyKey, deletedAt: null },
          select: { id: true },
        });
        if (committed) return this.answer(principal, committed.id, true);
        await this.giveBack(tokenId, now);
        return this.refusal(error);
      }
      if (result.created) return this.answer(principal, result.link.id, true);
      // A replay of the key. If that link was trashed meanwhile (a parallel call won, then the user
      // deleted it), retry once with a key salted by it instead of answering "not found".
      const live = await this.prisma.link.findFirst({
        where: { id: result.link.id, userId, deletedAt: null },
        select: { id: true },
      });
      if (live || attempt > 0) {
        await this.giveBack(tokenId, now);
        return this.answer(principal, result.link.id, false);
      }
      idempotencyKey = saveDedupeKey(userId, normalizedUrl, now, windowMs, result.link.id);
    }
  }

  /** Gives a reserved save back; a failure here is logged (fixed text) and never replaces the real answer. */
  private async giveBack(tokenId: string, now: Date): Promise<void> {
    try {
      await this.usage.releaseSave(tokenId, now);
    } catch {
      this.logger.warn('Could not give a reserved MCP save back');
    }
  }

  /**
   * The dedupe key of this address and window. A key already used by a link the user trashed meanwhile
   * (replays find trashed rows) is salted with that link's id, again for each further trashed link,
   * so saving after any number of deletes makes a new link.
   */
  private async freshKey(
    userId: string,
    normalizedUrl: string,
    now: Date,
    windowMs: number,
  ): Promise<string> {
    let salt = '';
    for (;;) {
      const key = saveDedupeKey(userId, normalizedUrl, now, windowMs, salt);
      const trashed = await this.prisma.link.findFirst({
        where: { userId, idempotencyKey: key, deletedAt: { not: null } },
        select: { id: true },
      });
      if (!trashed) return key;
      salt = trashed.id;
    }
  }

  private parseTags(tags: unknown): string[] | null {
    if (!Array.isArray(tags) || tags.length > LINK_LIMIT.TagsMax) return null;
    const names: string[] = [];
    for (const tag of tags as unknown[]) {
      const name = typeof tag === 'string' ? normalizeTagName(tag) : '';
      if (name.length === 0 || name.length > TAG_LIMIT.NameMax || hasControlChars(name))
        return null;
      names.push(name);
    }
    return names;
  }

  /** The saved link through the one allow-listed mapper, read back for the token's user only. */
  private async answer(
    principal: McpPrincipal,
    linkId: string,
    created: boolean,
  ): Promise<McpToolOutcome> {
    const row = await this.prisma.link.findFirst({
      where: { id: linkId, userId: principal.userId, deletedAt: null },
      select: MCP_LINK_SELECT,
    });
    if (!row) return this.failed(LINK_ERROR_MESSAGE.NotFound);
    const paths = await loadFolderPaths(this.prisma, principal.userId);
    return {
      kind: MCP_TOOL_CALL_KIND.Ok,
      structured: { created, link: { ...toMcpLink(row, paths, principal.includeNotes) } },
      count: 1,
    };
  }

  /**
   * A 4xx of the create path (quota, tag limit, a folder gone meanwhile) is a result the assistant
   * reads, but only when its message is one of ours; any other 4xx text becomes a generic refusal.
   */
  private refusal(error: unknown): McpToolOutcome {
    if (error instanceof HttpException && error.getStatus() < SERVER_ERROR_FROM) {
      return this.failed(
        isKnownRefusalMessage(error.message) ? error.message : MCP_ERROR_MESSAGE.SaveRefused,
      );
    }
    throw error;
  }

  private failed(message: string): McpToolOutcome {
    return { kind: MCP_TOOL_CALL_KIND.Error, message };
  }
}
