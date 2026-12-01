import type { HighlightListItem } from './highlight-list-item.interface';

/** `GET /api/highlights/revisit`: at most `HIGHLIGHT_LIMIT.RevisitCount` random own highlights. */
export interface HighlightRevisitResponse {
  items: HighlightListItem[];
}
