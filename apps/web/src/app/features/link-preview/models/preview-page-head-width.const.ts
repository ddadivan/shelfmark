/**
 * `PREVIEW_HEAD_WIDTH` for the pushed page's tablet head: it has no Related and no Wider, so it
 * keeps its words and buttons down to narrower widths (rem of the head's line, the page less
 * 1.5rem of padding). Row 2 always has room there, so nothing folds again in it (0).
 * `_preview-head.scss` draws the same lines.
 */
export const PREVIEW_PAGE_HEAD_WIDTH = {
  Icons: 54,
  Folded: 46,
  Rows: 42,
  RowsWider: 0,
  RowsDetails: 0,
  RowsAsk: 0,
  RowsStar: 0,
} as const;
