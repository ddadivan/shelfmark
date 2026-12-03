import { afterEach, describe, expect, it } from 'vitest';
import { TREE_MOVE_EDGE } from './models/tree-move-edge.const';
import { treeDropLine } from './tree-drop-line';

const rect = (top: number, height: number, left = 0, width = 200) =>
  ({ top, bottom: top + height, left, right: left + width, width, height }) as DOMRect;

/**
 * A list (top 100, 74 high) with two rows: level 1 at 100..136 (folder glyph from x = 30), level 2
 * at 137..173 (glyph from x = 46).
 */
function setup() {
  const list = document.createElement('ul');
  const first = document.createElement('div');
  first.dataset['uiTreeId'] = 'a';
  first.style.setProperty('--ui-tree-level', '1');
  const second = document.createElement('div');
  second.dataset['uiTreeId'] = 'b';
  second.style.setProperty('--ui-tree-level', '2');
  const glyphs = [first, second].map((row) => {
    const glyph = document.createElement('span');
    glyph.className = 'ui-tree__folder';
    row.append(glyph);
    return glyph;
  });
  list.append(first, second);
  document.body.append(list);
  const rects = new Map<Element, DOMRect>([
    [list, rect(100, 74)],
    [first, rect(100, 36)],
    [second, rect(137, 36)],
    [glyphs[0], rect(108, 20, 30, 20)],
    [glyphs[1], rect(145, 20, 46, 20)],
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

  it('sits in the gap after a row, from its folder glyph to the row end', () => {
    const ctx = setup();
    restore = ctx.restore;
    expect(treeDropLine(ctx.list, { rowId: 'a', edge: TREE_MOVE_EDGE.After })).toEqual({
      top: 36.5,
      left: 30,
      width: 170,
    });
  });

  it('starts further in under the glyph of a deeper row, and sits before a row', () => {
    const ctx = setup();
    restore = ctx.restore;
    expect(treeDropLine(ctx.list, { rowId: 'b', edge: TREE_MOVE_EDGE.Before })).toEqual({
      top: 36.5,
      left: 46,
      width: 154,
    });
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
