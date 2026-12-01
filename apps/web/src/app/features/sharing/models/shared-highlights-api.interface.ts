import type { PublicHighlightsResponse, SaveSharedHighlightsResponse } from '@shelfmark/contracts';
import type { Observable } from 'rxjs';

/**
 * Seam for the recipient side of a highlights share (ADR 0063 sections 4 and 6): the public page
 * (no session, an allow-list) and "Save to my shelf" (signed in).
 */
export interface SharedHighlightsApi {
  /** `GET /api/public/highlights/:token`; the one 404 for a missing, malformed or revoked token. */
  page(token: string): Observable<PublicHighlightsResponse>;
  /** `POST /api/shared-highlights/:token/save`: Unsorted, with the sender's highlights as copies. */
  save(token: string): Observable<SaveSharedHighlightsResponse>;
}
