import { Injectable } from '@nestjs/common';
import { ASK_ACTIVITY, searchTerms } from '@shelfmark/contracts';
import { escapeLike } from '../../../common/util/escape-like';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AskHighlightItem } from '../../models/ask-highlight-item.interface';
import { ASK_TOOL_LIMIT } from '../../models/ask-tool-limit.const';
import { ASK_TOOL_NAME } from '../../models/ask-tool-name.const';
import { ASK_UNTRUSTED_CONTENT_NOTE } from '../../models/ask-untrusted-content-note.const';
import type { AskParse } from '../../models/ask-parse.type';
import type { AskTool } from '../../models/ask-tool.interface';
import type { AskToolContext } from '../../models/ask-tool-context.interface';
import type { AskToolDefinition } from '../../models/ask-tool-definition.interface';
import type { AskToolOutcome } from '../../models/ask-tool-outcome.interface';
import { accept, argsObject, onlyKeys, optionalInt, optionalText, refuse } from './ask-tool-args';

const KEYS = ['query', 'ref', 'limit'] as const;
const UNKNOWN_REF = 'Unknown ref; use a ref from this conversation';

/** The narrowed arguments of `search_highlights`. */
export interface SearchHighlightsArgs {
  query: string | null;
  ref: number | null;
  limit: number;
}

/** `search_highlights` arguments: `query` words and/or one link `ref` (at least one), `limit`. */
export function parseSearchHighlightsArgs(input: unknown): AskParse<SearchHighlightsArgs> {
  const args = argsObject(input);
  if (args === null || !onlyKeys(args, KEYS)) return refuse('Unknown argument');
  const query = optionalText(args['query'], ASK_TOOL_LIMIT.QueryMax);
  if (!query.ok)
    return refuse(`query must be text of at most ${ASK_TOOL_LIMIT.QueryMax} characters`);
  const ref = optionalInt(args['ref'], 1, ASK_TOOL_LIMIT.RefMax, 0);
  if (ref === null) return refuse('ref must be a link ref number');
  if (query.value === null && ref === 0) return refuse('Give a query or a link ref');
  const limit = optionalInt(
    args['limit'],
    1,
    ASK_TOOL_LIMIT.HighlightsMax,
    ASK_TOOL_LIMIT.HighlightsDefault,
  );
  if (limit === null) {
    return refuse(`limit must be an integer from 1 to ${ASK_TOOL_LIMIT.HighlightsMax}`);
  }
  return accept({ query: query.value, ref: ref === 0 ? null : ref, limit });
}

function cut(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : text;
}

/**
 * `search_highlights` (ADR 0063 section 5): the session user's highlights of live links whose
 * passage (and note, only with "Include my notes", so a match never reveals a note that cannot be
 * shown) contains every word, newest first, optionally inside one link of this question (`ref`).
 * Results carry the link's ref and title, never ids; every `<` is escaped by `serializeToolData`.
 * Reads `highlights` through Prisma directly (no reader module). The first tool for "what did I mark
 * or note about …".
 */
@Injectable()
export class SearchHighlightsAskTool implements AskTool {
  readonly activity = ASK_ACTIVITY.Highlights;
  readonly definition: AskToolDefinition = {
    name: ASK_TOOL_NAME.SearchHighlights,
    description: `Search the passages the user highlighted in their saved articles (and the notes they wrote on them, when allowed), newest first. Use this first for "what did I mark / highlight / note about …". Give query words (every word must appear) and/or a link ref to look inside one article. Returns total and items, each with the ref of its link (cite it as [ref]), the passage and the day it was marked. ${ASK_UNTRUSTED_CONTENT_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', maxLength: ASK_TOOL_LIMIT.QueryMax },
        ref: { type: 'integer', minimum: 1, maximum: ASK_TOOL_LIMIT.RefMax },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: ASK_TOOL_LIMIT.HighlightsMax,
          default: ASK_TOOL_LIMIT.HighlightsDefault,
        },
      },
      additionalProperties: false,
    },
  };

  constructor(private readonly prisma: PrismaService) {}

  async call(context: AskToolContext, input: unknown): Promise<AskToolOutcome> {
    const parsed = parseSearchHighlightsArgs(input);
    if (!parsed.ok) return { isError: true, data: parsed.message, found: null };
    const userId = context.user.id;
    const { query, ref, limit } = parsed.value;
    let linkId: string | undefined;
    if (ref !== null) {
      linkId = context.refs.idFor(ref);
      if (linkId === undefined) return { isError: true, data: UNKNOWN_REF, found: null };
    }
    const where: Prisma.HighlightWhereInput = {
      userId,
      link: { userId, deletedAt: null },
      ...(linkId === undefined ? {} : { linkId }),
      AND: searchTerms(query ?? undefined).map((term) => {
        const escaped = escapeLike(term);
        const text: Prisma.HighlightWhereInput = {
          text: { contains: escaped, mode: 'insensitive' },
        };
        return context.includeNotes
          ? { OR: [text, { note: { contains: escaped, mode: 'insensitive' } }] }
          : text;
      }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.highlight.count({ where }),
      this.prisma.highlight.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        select: {
          text: true,
          note: true,
          createdAt: true,
          link: { select: { id: true, title: true } },
        },
      }),
    ]);
    const items = rows.flatMap((row): AskHighlightItem[] => {
      const linkRef = context.refs.refFor(row.link.id);
      if (linkRef === null) return [];
      const item: AskHighlightItem = {
        ref: linkRef,
        title: cut(row.link.title, ASK_TOOL_LIMIT.TitleMax),
        text: cut(row.text, ASK_TOOL_LIMIT.HighlightTextMax),
        markedOn: row.createdAt.toISOString().slice(0, 10),
      };
      if (context.includeNotes && row.note !== null) {
        item.note = cut(row.note, ASK_TOOL_LIMIT.NoteDetailMax);
      }
      return [item];
    });
    return { isError: false, data: { total, items }, found: total };
  }
}
