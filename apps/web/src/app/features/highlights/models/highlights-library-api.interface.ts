import type {
  HighlightArticlesResponse,
  HighlightListQuery,
  HighlightListResponse,
  HighlightRevisitResponse,
  HighlightSummaryResponse,
} from '@shelfmark/contracts';
import type { Observable } from 'rxjs';

/**
 * Seam for the highlights across links (`HIGHLIGHT_ENDPOINT.List`, `Summary`, `Revisit`, ADR
 * 0063): the Highlights page, the "In your highlights" group of Search, the sidebar count and
 * Revisit's group. One link's own list and its edits are `HighlightsApi` in the reader feature.
 */
export interface HighlightsLibraryApi {
  /** `sort=newest` (also a search): a keyset page of highlights of live links. */
  list(query: HighlightListQuery): Observable<HighlightListResponse>;
  /** `sort=article`: groups by article, a keyset page of articles. */
  articles(query: HighlightListQuery): Observable<HighlightArticlesResponse>;
  /** The counts of the sidebar entry and the page lead. */
  summary(): Observable<HighlightSummaryResponse>;
  /** At most `HIGHLIGHT_LIMIT.RevisitCount` random highlights, never one of `exclude`. */
  revisit(exclude?: readonly string[]): Observable<HighlightRevisitResponse>;
}
