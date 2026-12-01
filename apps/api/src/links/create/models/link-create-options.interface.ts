import type { LinkSaveSource } from '@shelfmark/contracts';

/** Where a create came from, set by the code path (never by a request header). */
export interface LinkCreateOptions {
  source: LinkSaveSource;
  /** Name of the MCP token, stored as `saved_via`; only an `mcp` save writes it. */
  savedVia?: string;
}
