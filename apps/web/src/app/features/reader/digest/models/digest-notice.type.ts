import type { DIGEST_NOTICE } from './digest-notice.const';

/** One of `DIGEST_NOTICE`. */
export type DigestNotice = (typeof DIGEST_NOTICE)[keyof typeof DIGEST_NOTICE];
