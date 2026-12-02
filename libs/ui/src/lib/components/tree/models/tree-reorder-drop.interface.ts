import type { TreePoint } from './tree-point.interface';

/** A row of one sibling list was dropped at `currentIndex` (it started at `previousIndex`), the pointer at `point`. */
export interface TreeReorderDrop {
  id: string;
  previousIndex: number;
  currentIndex: number;
  point: TreePoint;
}
