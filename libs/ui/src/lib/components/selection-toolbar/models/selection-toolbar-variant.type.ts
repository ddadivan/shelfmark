import type { SELECTION_TOOLBAR_VARIANT } from './selection-toolbar-variant.const';

/** One of `SELECTION_TOOLBAR_VARIANT`. */
export type SelectionToolbarVariant =
  (typeof SELECTION_TOOLBAR_VARIANT)[keyof typeof SELECTION_TOOLBAR_VARIANT];
