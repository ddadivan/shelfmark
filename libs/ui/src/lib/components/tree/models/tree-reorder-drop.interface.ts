import type { TreePoint } from './tree-point.interface';

/** A row was released (CDK drop) with the pointer at `point`; where it lands is the tree's call. */
export interface TreeReorderDrop {
  id: string;
  point: TreePoint;
}
