/** Where the stored Digest of the link stands: not asked yet, loading, here, or not readable. */
export const DIGEST_LOAD_STATE = {
  Idle: 'idle',
  Loading: 'loading',
  Ready: 'ready',
  Failed: 'failed',
} as const;
