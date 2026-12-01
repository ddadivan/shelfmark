/** `GET /api/highlights/summary`: the counts of the sidebar entry and the Highlights page lead. */
export interface HighlightSummaryResponse {
  /** Highlights of live links. */
  highlights: number;
  /** Live links that have at least one highlight. */
  articles: number;
}
