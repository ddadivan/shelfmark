/**
 * Stacking layer of a pane, low to high: float (a floating control that lives in the feature's DOM
 * and the top layer, like the Reader's selection toolbar), dialog (scrim and panel), menu (menus,
 * listboxes), toast, tooltip. The z-index values live in `styles/_overlay.scss`.
 */
export const OVERLAY_LAYER = {
  Float: 'float',
  Dialog: 'dialog',
  Menu: 'menu',
  Toast: 'toast',
  Tooltip: 'tooltip',
} as const;
