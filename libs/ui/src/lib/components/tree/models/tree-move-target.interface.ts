import type { TreeMoveAnchor } from './tree-move-anchor.interface';
import type { TreeMoveKind } from './tree-move-kind.type';

/**
 * Where a dragged folder row would land on release (one rule for every row, see
 * `resolveMoveTarget`). `parentId` is the new parent (`null` = the top level).
 * - `into`: a new last child of `parentId`; `rowId` is the folder that shows the drop highlight
 *   (`null` for the heading).
 * - `between`: at `index` among the children of `parentId` (counted without the dragged row);
 *   `anchor` says where the reorder line is drawn.
 * - `refused`: over the dragged row's descendant (`rowId`): shown as not allowed.
 */
export interface TreeMoveTarget {
  readonly kind: TreeMoveKind;
  readonly parentId: string | null;
  readonly rowId: string | null;
  readonly index?: number;
  readonly anchor?: TreeMoveAnchor;
}
