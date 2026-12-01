import type {
  CreateHighlightRequest,
  Highlight,
  LinkHighlightsResponse,
  UpdateHighlightRequest,
} from '@shelfmark/contracts';
import type { Observable } from 'rxjs';

/**
 * Seam for the highlights of one link (`HIGHLIGHT_ENDPOINT`, ADR 0063): the person's own marks and
 * received copies with their notes. Offsets index the canonical article text
 * (`readerArticleText`). The mock keeps them in memory until the real API is wired.
 */
export interface HighlightsApi {
  /** Reading order, orphaned ones last. */
  list(linkId: string): Observable<LinkHighlightsResponse>;
  /** 409 `Stale` / `Overlap` / `NoCopy`, 404 for an unknown link. */
  create(linkId: string, request: CreateHighlightRequest): Observable<Highlight>;
  /** The note of an own highlight (`null` or blank removes it). */
  update(id: string, request: UpdateHighlightRequest): Observable<Highlight>;
  /** Own or received; 204. */
  remove(id: string): Observable<void>;
}
