import { describe, expect, it } from 'vitest';
import type { UiTreeNode } from './models/tree-node.interface';
import { resolveMoveTarget } from './tree-move-target';
import { treeRowPlaces } from './tree-nodes';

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
const over = (rowId: string, rowFraction = 0.5) => ({ rowId, heading: false, rowFraction });

describe('resolveMoveTarget', () => {
  it('lets a nested folder go onto a folder of another branch', () => {
    expect(resolveMoveTarget('a1', over('b'), places)).toEqual({ id: 'b', valid: true });
    expect(resolveMoveTarget('a1x', over('b1'), places)).toEqual({ id: 'b1', valid: true });
  });

  it('lets a top-level folder go onto any other folder, also a nested one', () => {
    expect(resolveMoveTarget('c', over('a'), places)).toEqual({ id: 'a', valid: true });
    expect(resolveMoveTarget('c', over('a1x'), places)).toEqual({ id: 'a1x', valid: true });
  });

  it('treats the whole row of a non-sibling as the target', () => {
    expect(resolveMoveTarget('a1', over('b', 0.05), places)).toEqual({ id: 'b', valid: true });
    expect(resolveMoveTarget('a1', over('b', 0.95), places)).toEqual({ id: 'b', valid: true });
  });

  it('nests into a sibling only in the middle of its row', () => {
    expect(resolveMoveTarget('b', over('c', 0.5), places)).toEqual({ id: 'c', valid: true });
    expect(resolveMoveTarget('b', over('c', 0.1), places)).toBeNull();
    expect(resolveMoveTarget('b', over('c', 0.9), places)).toBeNull();
  });

  it('refuses the row itself and its descendants', () => {
    expect(resolveMoveTarget('a', over('a'), places)).toBeNull();
    expect(resolveMoveTarget('a', over('a1'), places)).toEqual({ id: 'a1', valid: false });
    expect(resolveMoveTarget('a', over('a1x'), places)).toEqual({ id: 'a1x', valid: false });
  });

  it('does nothing over the current parent or an unknown row', () => {
    expect(resolveMoveTarget('a1', over('a'), places)).toBeNull();
    expect(resolveMoveTarget('a1', over('zzz'), places)).toBeNull();
    const none = { rowId: null, heading: false, rowFraction: 0 };
    expect(resolveMoveTarget('a1', none, places)).toBeNull();
  });

  it('takes a nested folder to the top level over the heading, never a top-level one', () => {
    const heading = { rowId: null, heading: true, rowFraction: 0 };
    expect(resolveMoveTarget('a1x', heading, places)).toEqual({ id: null, valid: true });
    expect(resolveMoveTarget('b', heading, places)).toBeNull();
  });
});
