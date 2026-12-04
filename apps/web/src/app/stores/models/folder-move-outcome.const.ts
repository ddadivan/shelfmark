/**
 * How a folder move ended: `Placed` (in the new parent, at the place asked for), `Unplaced` (in
 * the new parent but at its end: the request that saves the place failed) or `Failed` (not moved).
 */
export const FOLDER_MOVE_OUTCOME = {
  Placed: 'placed',
  Unplaced: 'unplaced',
  Failed: 'failed',
} as const;
