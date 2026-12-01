import type { LinkShareResponse, UpdateLinkShareRequest } from '@shelfmark/contracts';
import type { Observable } from 'rxjs';

/**
 * Seam for the owner side of an article's highlights page (`SHARE_ENDPOINT.LinkShare`, ADR 0063
 * section 4): one share per article, read, created or changed in one `PUT`, and stopped.
 */
export interface LinkShareApi {
  /** `enabled: false` while the article has no share. 404 for a link that is not the person's. */
  get(linkId: string): Observable<LinkShareResponse>;
  /**
   * Creates the share with a new token, or changes the same one (the token never changes).
   * 400 without a pick, 403 for a demo account, 404 for a highlight that is not an own one of the
   * link, 409 at the per-user cap.
   */
  put(linkId: string, request: UpdateLinkShareRequest): Observable<LinkShareResponse>;
  /** Stops sharing at once (204); the token never returns. Idempotent. */
  stop(linkId: string): Observable<void>;
}
