import type { DIGEST_KIND } from './digest-kind.const';

/** One of `DIGEST_KIND`. */
export type DigestKind = (typeof DIGEST_KIND)[keyof typeof DIGEST_KIND];
