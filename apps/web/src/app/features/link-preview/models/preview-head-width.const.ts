/**
 * The head's stages by host width, in rem: below `Icons` the labels go, below `Folded` four
 * buttons (Wider, Details, Ask, the star) move into ⋯, below `Rows` the tools take a second row
 * and those four come back as icons there. They fold again only where row 2 runs out of room,
 * Wider first, then Details, Ask and the star (`Rows*`; row 2 needs 33.6rem for all four, the
 * star always fits the smallest panel, so it never folds again: 0). Measured with every tool there (Related,
 * Site | Reader, Aa, Ask, Notebook with a count, Open, star, Wider, Details, ⋯) and a title that
 * keeps 10rem, plus about 1rem for longer counts. The stylesheets draw the same lines with
 * container queries (`_preview-head.scss`), keep both in step.
 */
export const PREVIEW_HEAD_WIDTH = {
  Icons: 68,
  Folded: 57,
  Rows: 48,
  RowsWider: 34.5,
  RowsDetails: 32.5,
  RowsAsk: 31,
  RowsStar: 0,
} as const;
