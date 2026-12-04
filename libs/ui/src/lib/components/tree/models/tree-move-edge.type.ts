import type { TREE_MOVE_EDGE } from './tree-move-edge.const';

export type TreeMoveEdge = (typeof TREE_MOVE_EDGE)[keyof typeof TREE_MOVE_EDGE];
