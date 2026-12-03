import type { ReorderDropLine } from '../../utils/reorder-drop-line/models/reorder-drop-line.interface';
import type { TreeMoveAnchor } from './models/tree-move-anchor.interface';
import { TREE_MOVE_EDGE } from './models/tree-move-edge.const';

/** Each level indents its rows by one `rem` (the row padding in `tree.component.scss`). */
const INDENT_REM = 1;

/**
 * Where the reorder line of the tree is drawn (relative to `list`, the element that carries the
 * line): in the gap before or after the row of `anchor`, from the start of that row's level (the
 * rows' own background starts at the same edge on every level, the line steps in by the level) to
 * the row's end, and kept inside the list's own box. `null` when the row is not on screen.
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
  const level = Number.parseInt(row.style.getPropertyValue('--ui-tree-level'), 10) || 1;
  const rem =
    Number.parseFloat(
      row.ownerDocument.defaultView?.getComputedStyle(row.ownerDocument.documentElement).fontSize ??
        '16',
    ) || 16;
  const indent = (level - 1) * INDENT_REM * rem;
  // Before the first row or after the last one the line would sit half outside the list, where
  // the sidebar clips it: keep the whole 2px line inside.
  const top = Math.min(Math.max(edge - box.top, 1), Math.max(box.height - 1, 1));
  return {
    top,
    left: rect.left - box.left + indent,
    width: rect.width - indent,
  };
}
