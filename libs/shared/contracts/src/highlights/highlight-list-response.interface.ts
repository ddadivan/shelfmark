import type { HighlightListItem } from './highlight-list-item.interface';

/** `GET /api/highlights` with `sort=newest` (also search): a keyset page. */
export interface HighlightListResponse {
  items: HighlightListItem[];
  /** `null` on the last page. */
  nextCursor: string | null;
}
