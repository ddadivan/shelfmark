/**
 * Where a dragged folder row would be moved to on release: into the folder `id` (`null` = the top
 * level). `valid` is `false` for the row itself and its descendants (shown as not allowed).
 */
export interface TreeMoveTarget {
  readonly id: string | null;
  readonly valid: boolean;
}
