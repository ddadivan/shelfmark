import { describe, expect, it } from 'vitest';
import { TREE_MOVE_EDGE } from './models/tree-move-edge.const';
import { TREE_MOVE_KIND } from './models/tree-move-kind.const';
import type { UiTreeNode } from './models/tree-node.interface';
import { resolveMoveTarget } from './tree-move-target';
import { indexTreeNodes, treeRowPlaces } from './tree-nodes';

const nodes: UiTreeNode[] = [
  {
    id: 'a',
    name: 'A',
    children: [
      { id: 'a1', name: 'A1', children: [{ id: 'a1x', name: 'A1x' }] },
      { id: 'a2', name: 'A2' },
    ],
  },
  { id: 'b', name: 'B', children: [{ id: 'b1', name: 'B1' }] },
  { id: 'c', name: 'C' },
];
const places = treeRowPlaces(nodes);
const byId = indexTreeNodes(nodes);
const siblingsOf = (parentId: string | null) =>
  parentId === null ? nodes : (byId.get(parentId)?.children ?? []);
const over = (rowId: string, rowFraction = 0.5, rowOpen = false) => ({
  rowId,
  heading: false,
  rowFraction,
  rowOpen,
});
const resolve = (dragged: string, hit: ReturnType<typeof over>) =>
  resolveMoveTarget(dragged, hit, places, siblingsOf);

describe('resolveMoveTarget', () => {
  describe('before a row (top quarter)', () => {
    it('places it before the row as a child of the row parent, at the row level', () => {
      expect(resolve('c', over('b', 0.1))).toEqual({
        kind: TREE_MOVE_KIND.Between,
        parentId: null,
        rowId: 'b',
        index: 1,
        anchor: { rowId: 'b', edge: TREE_MOVE_EDGE.Before },
      });
    });

    it('works across levels: next to a nested folder, in its parent', () => {
      expect(resolve('c', over('a2', 0.1))).toMatchObject({
        parentId: 'a',
        index: 1,
        anchor: { rowId: 'a2', edge: TREE_MOVE_EDGE.Before },
      });
      expect(resolve('b', over('a1x', 0))).toMatchObject({ parentId: 'a1', index: 0 });
    });

    it('holds at the 0.25 edge only below it', () => {
      expect(resolve('c', over('b', 0.249))?.kind).toBe(TREE_MOVE_KIND.Between);
      expect(resolve('c', over('b', 0.25))?.kind).toBe(TREE_MOVE_KIND.Into);
    });
  });

  describe('into a row (middle half)', () => {
    it('nests into any folder, collapsed or open, at any level', () => {
      const into = (rowId: string) => ({ kind: TREE_MOVE_KIND.Into, parentId: rowId, rowId });
      expect(resolve('c', over('b'))).toEqual(into('b'));
      expect(resolve('c', over('a', 0.5, true))).toEqual(into('a'));
      expect(resolve('c', over('a1x', 0.75))).toEqual(into('a1x'));
      expect(resolve('a1', over('b'))).toEqual(into('b'));
      expect(resolve('a1x', over('b1'))).toEqual(into('b1'));
    });

    it('nests into a sibling too', () => {
      expect(resolve('b', over('c', 0.5))).toMatchObject({ kind: TREE_MOVE_KIND.Into });
    });
  });

  describe('after a row (bottom quarter)', () => {
    it('places it after a closed row, as a child of the row parent', () => {
      expect(resolve('c', over('a', 0.9))).toEqual({
        kind: TREE_MOVE_KIND.Between,
        parentId: null,
        rowId: 'a',
        index: 1,
        anchor: { rowId: 'a', edge: TREE_MOVE_EDGE.After },
      });
      expect(resolve('c', over('a2', 0.76))).toMatchObject({ parentId: 'a', index: 2 });
    });

    it('becomes the first child of an open row that shows children', () => {
      expect(resolve('c', over('a', 0.9, true))).toEqual({
        kind: TREE_MOVE_KIND.Between,
        parentId: 'a',
        rowId: 'a1',
        index: 0,
        anchor: { rowId: 'a1', edge: TREE_MOVE_EDGE.Before },
      });
    });

    it('skips the dragged row when it is the first child, and does nothing when it is the only child', () => {
      // A1 dragged over open A: the first visible child is A2, index 0 is A1's own place.
      expect(resolve('a1', over('a', 0.9, true))).toBeNull();
      // B1 is the only child and is dragged: no place under B, the bottom of its row does nothing.
      expect(resolve('b1', over('b', 0.9, true))).toBeNull();
      // A closed row (or an open one without children) is still "after the row".
      expect(resolve('b1', over('b', 0.9, false))).toMatchObject({
        parentId: null,
        index: 2,
        anchor: { rowId: 'b', edge: TREE_MOVE_EDGE.After },
      });
    });

    it('counts the index without the dragged row (same parent)', () => {
      expect(resolve('a', over('c', 0.9))).toMatchObject({ parentId: null, index: 2 });
      expect(resolve('c', over('a', 0.1))).toMatchObject({ parentId: null, index: 0 });
    });
  });

  it('refuses the row descendants, whatever the fraction', () => {
    for (const fraction of [0.1, 0.5, 0.9]) {
      expect(resolve('a', over('a1', fraction))).toEqual({
        kind: TREE_MOVE_KIND.Refused,
        parentId: 'a1',
        rowId: 'a1',
      });
      expect(resolve('a', over('a1x', fraction))?.kind).toBe(TREE_MOVE_KIND.Refused);
    }
  });

  it('does nothing over the row itself, an unknown row or none', () => {
    expect(resolve('a', over('a'))).toBeNull();
    expect(resolve('a1', over('zzz'))).toBeNull();
    expect(resolveMoveTarget('a1', { ...over('a'), rowId: null }, places, siblingsOf)).toBeNull();
  });

  it('does nothing when the result is the current parent and index', () => {
    // Before the next sibling, after the previous one, next to itself.
    expect(resolve('b', over('c', 0.1))).toBeNull();
    expect(resolve('b', over('a', 0.9))).toBeNull();
    expect(resolve('a2', over('a1x', 0.9))).toMatchObject({ parentId: 'a1' });
    expect(resolve('a1', over('a2', 0.1))).toBeNull();
    expect(resolve('a2', over('a1', 0.9))).toBeNull();
    // Into the folder it is already a child of.
    expect(resolve('a1', over('a'))).toBeNull();
  });

  it('takes a nested folder to the top level over the heading, never a top-level one', () => {
    const heading = { rowId: null, heading: true, rowFraction: 0, rowOpen: false };
    const top = { kind: TREE_MOVE_KIND.Into, parentId: null, rowId: null };
    expect(resolveMoveTarget('a1x', heading, places, siblingsOf)).toEqual(top);
    expect(resolveMoveTarget('b', heading, places, siblingsOf)).toBeNull();
  });
});
