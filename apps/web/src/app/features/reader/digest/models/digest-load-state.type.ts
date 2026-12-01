import type { DIGEST_LOAD_STATE } from './digest-load-state.const';

/** One of `DIGEST_LOAD_STATE`. */
export type DigestLoadState = (typeof DIGEST_LOAD_STATE)[keyof typeof DIGEST_LOAD_STATE];
