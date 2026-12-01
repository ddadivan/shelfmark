import type { DIGEST_SOURCE } from './digest-source.const';

/** One of `DIGEST_SOURCE`. */
export type DigestSource = (typeof DIGEST_SOURCE)[keyof typeof DIGEST_SOURCE];
