/**
 * A dragged row dropped over a sibling nests into it only in the middle of that row (between
 * these fractions of its height); near its edges the drop is a reorder next to it.
 */
export const TREE_MOVE_BAND = { Start: 0.25, End: 0.75 } as const;
