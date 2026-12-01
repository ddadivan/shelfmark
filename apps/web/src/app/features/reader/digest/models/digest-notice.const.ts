/**
 * What the Digest says about its last draft (a quiet line, never red, never a toast): the model
 * could not write one (`failed`), the allowance is used (`quota`), another question is still being
 * answered (`busy`), AI or Ask was turned off (`off`) or the link has no saved text (`no-copy`).
 * None of them was counted.
 */
export const DIGEST_NOTICE = {
  Failed: 'failed',
  Quota: 'quota',
  Busy: 'busy',
  Off: 'off',
  NoCopy: 'no-copy',
} as const;
