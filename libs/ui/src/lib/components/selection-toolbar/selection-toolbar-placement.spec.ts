import { describe, expect, it } from 'vitest';
import {
  placeSelectionToolbar,
  SELECTION_TOOLBAR_GAP_PX,
  SELECTION_TOOLBAR_MARGIN_PX,
} from './selection-toolbar-placement';

const SIZE = { width: 200, height: 40 };
const VIEWPORT = { width: 1000, height: 700 };

describe('placeSelectionToolbar', () => {
  it('centres the toolbar above the selection', () => {
    const placement = placeSelectionToolbar(
      { left: 400, top: 300, width: 100, height: 20 },
      SIZE,
      VIEWPORT,
    );
    expect(placement).toEqual({
      left: 350,
      top: 300 - SIZE.height - SELECTION_TOOLBAR_GAP_PX,
      below: false,
    });
  });

  it('goes below the selection when there is no room above', () => {
    const placement = placeSelectionToolbar(
      { left: 400, top: 20, width: 100, height: 20 },
      SIZE,
      VIEWPORT,
    );
    expect(placement.below).toBe(true);
    expect(placement.top).toBe(20 + 20 + SELECTION_TOOLBAR_GAP_PX);
  });

  it('stays inside the viewport at both edges', () => {
    const start = placeSelectionToolbar(
      { left: 0, top: 300, width: 10, height: 20 },
      SIZE,
      VIEWPORT,
    );
    expect(start.left).toBe(SELECTION_TOOLBAR_MARGIN_PX);
    const end = placeSelectionToolbar(
      { left: 990, top: 300, width: 10, height: 20 },
      SIZE,
      VIEWPORT,
    );
    expect(end.left).toBe(VIEWPORT.width - SIZE.width - SELECTION_TOOLBAR_MARGIN_PX);
  });

  it('keeps a toolbar placed below inside the bottom edge', () => {
    const placement = placeSelectionToolbar(
      { left: 400, top: 5, width: 100, height: 690 },
      SIZE,
      VIEWPORT,
    );
    expect(placement.below).toBe(true);
    expect(placement.top).toBe(VIEWPORT.height - SIZE.height - SELECTION_TOOLBAR_MARGIN_PX);
  });
});
