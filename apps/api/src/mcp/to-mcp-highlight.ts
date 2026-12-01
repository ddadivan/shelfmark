import type { McpHighlight } from './models/mcp-highlight.interface';
import type { McpHighlightRow } from './models/mcp-highlight-row.type';

/**
 * The only way a highlight leaves through the MCP server (ADR 0063 section 5): the allow-listed
 * fields, and the note only when the token includes notes. Callers pass highlights of live links
 * of the token's user only.
 */
export function toMcpHighlight(row: McpHighlightRow, includeNotes: boolean): McpHighlight {
  const highlight: McpHighlight = {
    linkId: row.link.id,
    linkTitle: row.link.title,
    linkUrl: row.link.url,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
  };
  if (includeNotes) highlight.note = row.note;
  return highlight;
}
