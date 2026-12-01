import { Injectable } from '@nestjs/common';
import { MCP_LIMIT, hasControlChars, searchTerms } from '@shelfmark/contracts';
import { escapeLike } from '../../common/util/escape-like';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { GetHighlightsArgs } from '../models/get-highlights-args.interface';
import { MCP_HIGHLIGHT_SCHEMA } from '../models/mcp-highlight-schema.const';
import { MCP_HIGHLIGHT_SELECT } from '../models/mcp-highlight-select.const';
import type { McpParseResult } from '../models/mcp-parse-result.type';
import type { McpPrincipal } from '../models/mcp-principal.interface';
import { MCP_READ_ONLY_ANNOTATIONS } from '../models/mcp-read-only-annotations.const';
import type { McpTool } from '../models/mcp-tool.interface';
import { MCP_TOOL_CALL_KIND } from '../models/mcp-tool-call-kind.const';
import type { McpToolDefinition } from '../models/mcp-tool-definition.interface';
import { MCP_TOOL_NAME } from '../models/mcp-tool-name.const';
import type { McpToolOutcome } from '../models/mcp-tool-outcome.type';
import { MCP_UNTRUSTED_CONTENT_NOTE } from '../models/mcp-untrusted-content-note.const';
import { toMcpHighlight } from '../to-mcp-highlight';
import { hasOnlyKeys, invalidArgs, isUuid, validArgs } from './tool-args';

const KEYS = ['linkId', 'query', 'limit'] as const;

/**
 * `get_highlights`: the user's highlights of live links, newest first, of one link (`linkId`, from
 * `search_links`) and/or whose passage contains every word of `query` (the note too, only for a
 * token with "Include my notes": which highlights match must not reveal what a note says). A foreign
 * or missing link simply matches nothing. Read-only; every row goes through `toMcpHighlight`.
 */
@Injectable()
export class GetHighlightsTool implements McpTool<GetHighlightsArgs> {
  readonly definition: McpToolDefinition = {
    name: MCP_TOOL_NAME.GetHighlights,
    title: 'Get highlights',
    description: `Read the passages the user highlighted in their saved articles, newest first. Give a link id (from search_links) for one article and/or words that must appear in the passage (or the note, when this connection includes notes). ${MCP_UNTRUSTED_CONTENT_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        linkId: { type: 'string', format: 'uuid', description: 'Only highlights of this link' },
        query: { type: 'string', minLength: 1, maxLength: MCP_LIMIT.QueryMax },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: MCP_LIMIT.SearchLimitMax,
          default: MCP_LIMIT.SearchLimitDefault,
        },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: { items: { type: 'array', items: MCP_HIGHLIGHT_SCHEMA } },
      required: ['items'],
      additionalProperties: false,
    },
    annotations: MCP_READ_ONLY_ANNOTATIONS,
  };

  constructor(private readonly prisma: PrismaService) {}

  parse(args: Record<string, unknown>): McpParseResult<GetHighlightsArgs> {
    if (!hasOnlyKeys(args, KEYS)) return invalidArgs('Unknown argument');
    const { linkId, query, limit } = args;
    if (linkId !== undefined && !isUuid(linkId)) return invalidArgs('linkId must be a UUID');
    let words: string | undefined;
    if (query !== undefined) {
      words = typeof query === 'string' ? query.trim() : '';
      if (words.length === 0 || words.length > MCP_LIMIT.QueryMax || hasControlChars(words)) {
        return invalidArgs(`query must be 1 to ${MCP_LIMIT.QueryMax} characters of text`);
      }
    }
    if (linkId === undefined && words === undefined) {
      return invalidArgs('Give a linkId or a query');
    }
    const count = limit ?? MCP_LIMIT.SearchLimitDefault;
    if (
      typeof count !== 'number' ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > MCP_LIMIT.SearchLimitMax
    ) {
      return invalidArgs(`limit must be an integer from 1 to ${MCP_LIMIT.SearchLimitMax}`);
    }
    return validArgs({
      limit: count,
      ...(linkId === undefined ? {} : { linkId }),
      ...(words === undefined ? {} : { query: words }),
    });
  }

  async run(principal: McpPrincipal, args: GetHighlightsArgs): Promise<McpToolOutcome> {
    const { userId } = principal;
    const where: Prisma.HighlightWhereInput = {
      userId,
      link: { userId, deletedAt: null },
      ...(args.linkId === undefined ? {} : { linkId: args.linkId }),
      AND: searchTerms(args.query).map((term) => {
        const escaped = escapeLike(term);
        const text: Prisma.HighlightWhereInput = {
          text: { contains: escaped, mode: 'insensitive' },
        };
        return principal.includeNotes
          ? { OR: [text, { note: { contains: escaped, mode: 'insensitive' } }] }
          : text;
      }),
    };
    const rows = await this.prisma.highlight.findMany({
      where,
      select: MCP_HIGHLIGHT_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: args.limit,
    });
    const items = rows.map((row) => toMcpHighlight(row, principal.includeNotes));
    return { kind: MCP_TOOL_CALL_KIND.Ok, structured: { items }, count: items.length };
  }
}
