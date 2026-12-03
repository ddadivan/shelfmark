import type { TreePoint } from './tree-point.interface';

/** The pointer moved while a folder row is dragged. */
export interface UiTreeReorderHover {
  /** Pointer position in viewport coordinates. */
  readonly point: TreePoint;
  /**
   * The pointer is over a place of the tree: a folder row (also the dragged row's own place and
   * its descendants) or the top-level zone. `false` over anything else, in or out of the tree.
   */
  readonly onPlace: boolean;
  /** `id` of the row under the pointer that cannot take the dragged row (a descendant), else `null`. */
  readonly refusedId: string | null;
}
