/** Order of `GET /api/highlights`: newest first, or grouped by article (`HighlightArticlesResponse`). */
export const HIGHLIGHT_SORT = {
  Newest: 'newest',
  Article: 'article',
} as const;
