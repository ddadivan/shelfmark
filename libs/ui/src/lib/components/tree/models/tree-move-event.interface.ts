import type { UiTreeNode } from './tree-node.interface';

/**
 * A folder row was dropped onto another folder (or onto the heading, the top level): it asks to
 * become a child of `parentId` (`null` = the top level). The tree only refuses the row itself and
 * its descendants; the feature saves the move and may refuse for its own rules.
 */
export interface UiTreeMoveEvent {
  node: UiTreeNode;
  parentId: string | null;
}
