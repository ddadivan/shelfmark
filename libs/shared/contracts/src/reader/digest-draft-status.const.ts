/** Outcome of `POST /api/links/:id/digest/draft`. */
export const DIGEST_DRAFT_STATUS = {
  /** `digest` holds the draft (not stored until the person saves it). */
  Ready: 'ready',
  /** The model could not write one now; the question was refunded. */
  Failed: 'failed',
  /** The Ask allowance (day or month) is used up: no model call, nothing counted. */
  Quota: 'quota',
} as const;
