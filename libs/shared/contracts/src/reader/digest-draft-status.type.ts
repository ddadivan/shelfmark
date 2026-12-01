import type { DIGEST_DRAFT_STATUS } from './digest-draft-status.const';

/** One of `DIGEST_DRAFT_STATUS`. */
export type DigestDraftStatus = (typeof DIGEST_DRAFT_STATUS)[keyof typeof DIGEST_DRAFT_STATUS];
