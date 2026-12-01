import type { Highlight } from './highlight.interface';

/** `GET /api/links/:id/highlights`: reading order (by start offset), orphaned ones last. */
export interface LinkHighlightsResponse {
  items: Highlight[];
}
