import type { ReorderDropLine } from '../../utils/reorder-drop-line/models/reorder-drop-line.interface';
import type { TreeMoveAnchor } from './models/tree-move-anchor.interface';
import { TREE_MOVE_EDGE } from './models/tree-move-edge.const';

/**
 * Where the folder glyph of `row` begins (viewport x): the line starts under it, so the level the
 * row lands at reads at a glance (the glyph sits further in with every level). A row without a
 * glyph falls back to its own start.
 */
function glyphStart(row: HTMLElement): number {
  return (row.querySelector('.ui-tree__folder') ?? row).getBoundingClientRect().left;
}

/**
 * Where the reorder line of the tree is drawn (relative to `list`, the element that carries the
 * line): in the gap before or after the row of `anchor`, from the start of the folder glyph of
 * that row's level (see `glyphStart`) to the row's end, and kept inside the list's own box.
 * `null` when the row is not on screen.
 */
export function treeDropLine(list: HTMLElement, anchor: TreeMoveAnchor): ReorderDropLine | null {
  const row = [...list.querySelectorAll<HTMLElement>('[data-ui-tree-id]')].find(
    (candidate) => candidate.dataset['uiTreeId'] === anchor.rowId,
  );
  if (!row) {
    return null;
  }
  const box = list.getBoundingClientRect();
  const rect = row.getBoundingClientRect();
  // The gap between two rows is 1px: its middle is half a pixel off the row's edge.
  const edge = anchor.edge === TREE_MOVE_EDGE.Before ? rect.top - 0.5 : rect.bottom + 0.5;
  const left = glyphStart(row);
  // Before the first row or after the last one the line would sit half outside the list, where
  // the sidebar clips it: keep the whole 2px line inside.
  const top = Math.min(Math.max(edge - box.top, 1), Math.max(box.height - 1, 1));
  return {
    top,
    left: left - box.left,
    width: rect.right - left,
  };
}
