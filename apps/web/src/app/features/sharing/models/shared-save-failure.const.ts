/** Why "Save to my shelf" did not work, for the toast. */
export const SHARED_SAVE_FAILURE = {
  /** The share was stopped, or the link is wrong. */
  NotShared: 'notShared',
  /** The shelf is full. */
  Full: 'full',
  /** Anything else. */
  Failed: 'failed',
} as const;
