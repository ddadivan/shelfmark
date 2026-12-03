import type { TreePoint } from './tree-point.interface';

/** The pointer moved while a folder row is dragged. */
export interface UiTreeReorderHover {
  /** Pointer position in viewport coordinates. */
  readonly point: TreePoint;
  /** `id` of the row under the pointer that cannot take the dragged row (a descendant), else `null`. */
  readonly refusedId: string | null;
}
