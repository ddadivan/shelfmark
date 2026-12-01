import type { HIGHLIGHT_ORIGIN } from './highlight-origin.const';

/** One of `HIGHLIGHT_ORIGIN`. */
export type HighlightOrigin = (typeof HIGHLIGHT_ORIGIN)[keyof typeof HIGHLIGHT_ORIGIN];
