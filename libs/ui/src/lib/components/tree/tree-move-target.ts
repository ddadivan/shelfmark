import type { TreeMoveHit } from './models/tree-move-hit.interface';
import type { TreeMoveTarget } from './models/tree-move-target.interface';
import type { UiTreeNode } from './models/tree-node.interface';
import type { TreeRowPlace } from './models/tree-row-place.interface';
import { TREE_MOVE_BAND } from './models/tree-move-band.const';
import { TREE_MOVE_EDGE } from './models/tree-move-edge.const';
import { TREE_MOVE_KIND } from './models/tree-move-kind.const';
import { treeAncestors } from './tree-nodes';

/**
 * Where a release would put the dragged folder, or `null` when nothing would change (its own
 * place, the heading while it is already top level, its current parent). One pointer rule for
 * every folder row, at every level, collapsed or open, with `f` the pointer's fraction of the row:
 * - `f < 0.25`: before the row, as a child of the row's parent;
 * - `0.25 <= f <= 0.75`: into the row, as its last child;
 * - `f > 0.75`: after the row; when the row is open and shows children it is their first place
 *   instead (the line is under the row, at the children's level).
 * The heading is the top level (appended). The row's descendants are `refused`.
 * `siblingsOf(parentId)` lists the folder rows under a parent (`null` = the top level).
 */
export function resolveMoveTarget(
  draggedId: string,
  hit: TreeMoveHit,
  places: ReadonlyMap<string, TreeRowPlace>,
  siblingsOf: (parentId: string | null) => readonly UiTreeNode[],
): TreeMoveTarget | null {
  const current = places.get(draggedId)?.parent ?? null;
  if (hit.heading) {
    return current === null ? null : { kind: TREE_MOVE_KIND.Into, parentId: null, rowId: null };
  }
  const id = hit.rowId;
  if (id === null || id === draggedId || !places.has(id)) {
    return null;
  }
  if (treeAncestors(id, places).includes(draggedId)) {
    return { kind: TREE_MOVE_KIND.Refused, parentId: id, rowId: id };
  }
  const target = place(draggedId, id, hit, places, siblingsOf);
  return target && !isCurrentPlace(draggedId, target, current, siblingsOf) ? target : null;
}

function place(
  draggedId: string,
  id: string,
  hit: TreeMoveHit,
  places: ReadonlyMap<string, TreeRowPlace>,
  siblingsOf: (parentId: string | null) => readonly UiTreeNode[],
): TreeMoveTarget | null {
  const fraction = hit.rowFraction;
  if (fraction >= TREE_MOVE_BAND.Start && fraction <= TREE_MOVE_BAND.End) {
    // Into its own parent changes nothing worth a target: the row is already a child there.
    return places.get(draggedId)?.parent === id
      ? null
      : { kind: TREE_MOVE_KIND.Into, parentId: id, rowId: id };
  }
  const before = fraction < TREE_MOVE_BAND.Start;
  if (!before && hit.rowOpen) {
    const children = siblingsOf(id);
    if (children.length > 0) {
      // The line is under the row, before its first child that is not the dragged one. When the
      // dragged row is the only child there is no such place: the bottom of the row does nothing.
      const first = children.find((child) => child.id !== draggedId);
      return first
        ? {
            kind: TREE_MOVE_KIND.Between,
            parentId: id,
            rowId: first.id,
            index: 0,
            anchor: { rowId: first.id, edge: TREE_MOVE_EDGE.Before },
          }
        : null;
    }
  }
  const parentId = places.get(id)?.parent ?? null;
  const rest = siblingsOf(parentId).filter((sibling) => sibling.id !== draggedId);
  const at = rest.findIndex((sibling) => sibling.id === id);
  return {
    kind: TREE_MOVE_KIND.Between,
    parentId,
    rowId: id,
    index: before ? at : at + 1,
    anchor: { rowId: id, edge: before ? TREE_MOVE_EDGE.Before : TREE_MOVE_EDGE.After },
  };
}

/** The target is where the dragged row already is: same parent and, for a line, same index. */
function isCurrentPlace(
  draggedId: string,
  target: TreeMoveTarget,
  current: string | null,
  siblingsOf: (parentId: string | null) => readonly UiTreeNode[],
): boolean {
  if (target.kind !== TREE_MOVE_KIND.Between || target.parentId !== current) {
    return false;
  }
  return siblingsOf(current).findIndex((sibling) => sibling.id === draggedId) === target.index;
}
