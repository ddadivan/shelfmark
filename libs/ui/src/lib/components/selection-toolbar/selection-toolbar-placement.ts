import type { SelectionToolbarAnchor } from './models/selection-toolbar-anchor.interface';
import type { SelectionToolbarPlacement } from './models/selection-toolbar-placement.interface';

/** Space between the selection and the toolbar, and the minimum distance to the viewport edge. */
export const SELECTION_TOOLBAR_GAP_PX = 8;
export const SELECTION_TOOLBAR_MARGIN_PX = 8;

/**
 * Places a toolbar of `width` x `height` over a selection: centred on it and above it, below it
 * when there is no room above, kept `SELECTION_TOOLBAR_MARGIN_PX` inside the viewport.
 */
export function placeSelectionToolbar(
  anchor: SelectionToolbarAnchor,
  size: { readonly width: number; readonly height: number },
  viewport: { readonly width: number; readonly height: number },
): SelectionToolbarPlacement {
  const margin = SELECTION_TOOLBAR_MARGIN_PX;
  const centred = anchor.left + anchor.width / 2 - size.width / 2;
  const left = Math.max(margin, Math.min(centred, viewport.width - size.width - margin));
  const above = anchor.top - size.height - SELECTION_TOOLBAR_GAP_PX;
  if (above >= margin) {
    return { left, top: above, below: false };
  }
  const below = anchor.top + anchor.height + SELECTION_TOOLBAR_GAP_PX;
  const top = Math.max(margin, Math.min(below, viewport.height - size.height - margin));
  return { left, top, below: true };
}
