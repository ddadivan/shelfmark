import { afterEach, describe, expect, it } from 'vitest';
import { TREE_MOVE_EDGE } from './models/tree-move-edge.const';
import { treeDropLine } from './tree-drop-line';

const rect = (top: number, height: number, left = 0, width = 200) =>
  ({ top, bottom: top + height, left, right: left + width, width, height }) as DOMRect;

/** A list (top 100, 74 high) with two rows: level 1 at 100..136, level 2 at 137..173. */
function setup() {
  const list = document.createElement('ul');
  const first = document.createElement('div');
  first.dataset['uiTreeId'] = 'a';
  first.style.setProperty('--ui-tree-level', '1');
  const second = document.createElement('div');
  second.dataset['uiTreeId'] = 'b';
  second.style.setProperty('--ui-tree-level', '2');
  list.append(first, second);
  document.body.append(list);
  const rects = new Map<Element, DOMRect>([
    [list, rect(100, 74)],
    [first, rect(100, 36)],
    [second, rect(137, 36)],
  ]);
  const real = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return rects.get(this) ?? real.call(this);
  };
  return { list, restore: () => (Element.prototype.getBoundingClientRect = real) };
}

describe('treeDropLine', () => {
  let restore = () => undefined as unknown;
  afterEach(() => {
    restore();
    document.body.replaceChildren();
  });

  it('sits in the gap after a row, at the full width of a first-level row', () => {
    const ctx = setup();
    restore = ctx.restore;
    expect(treeDropLine(ctx.list, { rowId: 'a', edge: TREE_MOVE_EDGE.After })).toEqual({
      top: 36.5,
      left: 0,
      width: 200,
    });
  });

  it('steps in by one rem per level and sits before a row', () => {
    const ctx = setup();
    restore = ctx.restore;
    const line = treeDropLine(ctx.list, { rowId: 'b', edge: TREE_MOVE_EDGE.Before });
    expect(line?.top).toBe(36.5);
    expect(line?.left).toBeGreaterThan(0);
    expect(line?.left).toBe(200 - (line?.width ?? 0));
  });

  it('keeps the whole line inside the list after the last row and before the first', () => {
    const ctx = setup();
    restore = ctx.restore;
    expect(treeDropLine(ctx.list, { rowId: 'b', edge: TREE_MOVE_EDGE.After })?.top).toBe(73);
    expect(treeDropLine(ctx.list, { rowId: 'a', edge: TREE_MOVE_EDGE.Before })?.top).toBe(1);
  });

  it('draws nothing for a row that is not there', () => {
    const ctx = setup();
    restore = ctx.restore;
    expect(treeDropLine(ctx.list, { rowId: 'zzz', edge: TREE_MOVE_EDGE.After })).toBeNull();
  });
});
