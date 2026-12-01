/** Messages of the Digest routes. */
export const DIGEST_ERROR_MESSAGE = {
  /** 409: another question of the user (Ask, article ask or a draft) is running. */
  Busy: 'Another question is still running',
  /** 400: a Digest needs at least one non-blank point. */
  NoPoints: 'Add at least one point',
} as const;
