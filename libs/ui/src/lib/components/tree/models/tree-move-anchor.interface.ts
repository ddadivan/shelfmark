import type { TreeMoveEdge } from './tree-move-edge.type';

/** A visible row and the side of it where the reorder line is drawn. */
export interface TreeMoveAnchor {
  readonly rowId: string;
  readonly edge: TreeMoveEdge;
}
