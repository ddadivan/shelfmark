/** Highlight routes (ADR 0063). `:id` is a link id on `LinkHighlights`, a highlight id on `Highlight`. */
export const HIGHLIGHT_ENDPOINT = {
  /** `GET`: `LinkHighlightsResponse` of an own live link. `POST`: `CreateHighlightRequest`, 201 `Highlight`. */
  LinkHighlights: '/api/links/:id/highlights',
  /** `PATCH`: `UpdateHighlightRequest` (own origin only). `DELETE`: 204 (own or received). */
  Highlight: '/api/highlights/:id',
  /** `GET`: `HighlightListQuery`, answers `HighlightListResponse` or, for `sort=article`, `HighlightArticlesResponse`. */
  List: '/api/highlights',
  /** `GET`: `HighlightSummaryResponse`, the counts of the sidebar. */
  Summary: '/api/highlights/summary',
  /** `GET ?exclude=`: `HighlightRevisitResponse`, random own highlights older than `RevisitMinAgeDays`. */
  Revisit: '/api/highlights/revisit',
} as const;
