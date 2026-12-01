import type {
  DraftDigestRequest,
  DraftDigestResponse,
  LinkDigest,
  PutLinkDigestRequest,
} from '@shelfmark/contracts';
import type { Observable } from 'rxjs';

/**
 * Seam for the Digest of one link (`DIGEST_ENDPOINT`, ADR 0063 section 3): the points the person
 * kept, with quotes from their highlights, and an AI draft. The mock keeps it in memory.
 */
export interface DigestApi {
  /** The stored Digest, `null` when the link has none; 404 for an unknown link. */
  get(linkId: string): Observable<LinkDigest | null>;
  /** Stores or replaces it; 400 without a point, 404 for an unknown link. */
  put(linkId: string, request: PutLinkDigestRequest): Observable<LinkDigest>;
  /** Removes it (204, also when there was none). */
  remove(linkId: string): Observable<void>;
  /**
   * An AI draft; nothing is stored. The status is `ready` (with the digest), `failed` (not
   * counted) or `quota`; 409 when AI is off, another question runs or the link has no saved copy.
   */
  draft(linkId: string, request: DraftDigestRequest): Observable<DraftDigestResponse>;
}
