import type { UiTreeNode } from './tree-node.interface';

/**
 * A folder row was dropped on another parent: onto a folder (a new last child), onto the heading
 * (the top level) or between rows of another level. It asks to become a child of `parentId`
 * (`null` = the top level) at `index` among that parent's children, counted without the moved
 * row; no `index` means the end. The tree only refuses the row itself and its descendants; the
 * feature saves the move and may refuse for its own rules. A move among the siblings of the same
 * parent is a `UiTreeReorderEvent` instead.
 */
export interface UiTreeMoveEvent {
  node: UiTreeNode;
  parentId: string | null;
  index?: number;
}
