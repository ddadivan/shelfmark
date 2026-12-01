/** Limits of the highlights share link (ADR 0063 section 4). */
export const LINK_SHARE_LIMIT = {
  /** Shares (one per article) per user; creating another answers 409. */
  PerUserMax: 100,
} as const;
