import type { TreeMoveHit } from './models/tree-move-hit.interface';
import type { TreeMoveTarget } from './models/tree-move-target.interface';
import type { TreeRowPlace } from './models/tree-row-place.interface';
import { TREE_MOVE_BAND } from './models/tree-move-band.const';
import { treeAncestors } from './tree-nodes';

/**
 * Where a release would move the dragged folder, or `null` when it would not move it (a reorder
 * or a drop in its own place). Any folder may go onto any other folder, collapsed or not, or onto
 * the heading to reach the top level; the row itself and its descendants are `valid: false`.
 * Over a sibling only the middle of the row nests (the edges reorder); over any other row the
 * whole row is a target.
 */
export function resolveMoveTarget(
  draggedId: string,
  hit: TreeMoveHit,
  places: ReadonlyMap<string, TreeRowPlace>,
): TreeMoveTarget | null {
  const parent = places.get(draggedId)?.parent ?? null;
  if (hit.heading) {
    return parent === null ? null : { id: null, valid: true };
  }
  const id = hit.rowId;
  if (id === null || id === draggedId || id === parent || !places.has(id)) {
    return null;
  }
  if (treeAncestors(id, places).includes(draggedId)) {
    return { id, valid: false };
  }
  const sibling = (places.get(id)?.parent ?? null) === parent;
  if (sibling && (hit.rowFraction < TREE_MOVE_BAND.Start || hit.rowFraction > TREE_MOVE_BAND.End)) {
    return null;
  }
  return { id, valid: true };
}
