import type { TREE_MOVE_KIND } from './tree-move-kind.const';

export type TreeMoveKind = (typeof TREE_MOVE_KIND)[keyof typeof TREE_MOVE_KIND];
