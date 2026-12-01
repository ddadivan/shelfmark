/** Limits of a Digest (ADR 0063 section 3). */
export const DIGEST_LIMIT = {
  PointsMax: 12,
  PointMax: 500,
  GoalMax: 200,
  /** Highlights quoted in one Digest. */
  QuotesMax: 12,
} as const;
