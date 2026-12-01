/** The narrowed arguments of `get_highlights` (at least one of `linkId` and `query`). */
export interface GetHighlightsArgs {
  linkId?: string;
  /** Trimmed, 1 to `MCP_LIMIT.QueryMax` characters. */
  query?: string;
  limit: number;
}
