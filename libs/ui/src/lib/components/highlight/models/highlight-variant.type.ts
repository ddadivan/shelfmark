import type { HIGHLIGHT_VARIANT } from './highlight-variant.const';

/** One of `HIGHLIGHT_VARIANT`. */
export type HighlightVariant = (typeof HIGHLIGHT_VARIANT)[keyof typeof HIGHLIGHT_VARIANT];
