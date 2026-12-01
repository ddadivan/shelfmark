import type { HIGHLIGHT_LINE_SIZE } from './highlight-line-size.const';

/** One of `HIGHLIGHT_LINE_SIZE`. */
export type HighlightLineSize = (typeof HIGHLIGHT_LINE_SIZE)[keyof typeof HIGHLIGHT_LINE_SIZE];
