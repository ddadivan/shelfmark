import type { PublicDigest } from './public-digest.interface';
import type { PublicHighlight } from './public-highlight.interface';
import type { PublicHighlightsLink } from './public-highlights-link.interface';

/**
 * `GET /api/public/highlights/:token` (no session): an allow-list, nothing else. Never the article
 * copy, text around a passage, ids, tags, folder, e-mail or other highlights.
 */
export interface PublicHighlightsResponse {
  /** The owner's first name, read live, only while "Show my name" is on; else `null`. */
  sharedBy: string | null;
  updatedAt: string;
  link: PublicHighlightsLink;
  /** Picked passages in reading order. */
  items: PublicHighlight[];
  /** The Digest, only while "Show my digest" is on and one exists; else `null`. */
  digest: PublicDigest | null;
}
