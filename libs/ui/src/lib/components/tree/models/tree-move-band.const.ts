/**
 * The pointer's place inside a folder row, as a fraction of its height: above `Start` a dragged
 * folder lands before the row, from `Start` to `End` it nests into the row, below `End` it lands
 * after the row. The same on every row at every level.
 */
export const TREE_MOVE_BAND = { Start: 0.25, End: 0.75 } as const;
