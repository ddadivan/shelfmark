/**
 * The share of one article as its owner sees it (`GET|PUT /api/links/:id/share`). One public link
 * per article: `/s/<token>` carries the picked highlights and, when `showDigest` is on, the
 * Digest. `enabled: false` means no share exists; the other fields then hold their defaults.
 */
export interface LinkShareResponse {
  enabled: boolean;
  /** 22 base64url characters (128 random bits), never changes while the share lives; `null` when none. */
  token: string | null;
  /** Web path of the public page (`/s/<token>`); `null` when none. */
  path: string | null;
  /** Ids of the own highlights picked for the page. */
  highlightIds: string[];
  /** Guests see the notes of the picked highlights. Default on. */
  showNotes: boolean;
  /** Guests see the owner's first name. Default on. */
  showName: boolean;
  /** Guests see the article's Digest. Default off. */
  showDigest: boolean;
  /** ISO time of the last change; `null` when none. */
  updatedAt: string | null;
}
