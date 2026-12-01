import type { HighlightSort } from './highlight-sort.type';

/** Query of `GET /api/highlights`. */
export interface HighlightListQuery {
  /** Words searched in the passage and the note (escaped `ILIKE`). */
  q?: string;
  /** Default `newest`. */
  sort?: HighlightSort;
  /** Opaque keyset cursor of the previous page. */
  cursor?: string;
  /** 1 to `HIGHLIGHT_LIMIT.ListPageMax`. */
  limit?: number;
}
