import type { Prisma } from '../../generated/prisma/client';
import type { MCP_HIGHLIGHT_SELECT } from './mcp-highlight-select.const';

/** A highlight row as `MCP_HIGHLIGHT_SELECT` reads it. */
export type McpHighlightRow = Prisma.HighlightGetPayload<{
  select: typeof MCP_HIGHLIGHT_SELECT;
}>;
