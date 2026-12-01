import type { HIGHLIGHT_SORT } from './highlight-sort.const';

/** One of `HIGHLIGHT_SORT`. */
export type HighlightSort = (typeof HIGHLIGHT_SORT)[keyof typeof HIGHLIGHT_SORT];
