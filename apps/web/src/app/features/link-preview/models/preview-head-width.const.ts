/**
 * The head's stages by host width, in rem: below `Icons` the labels go, below `Folded` four
 * buttons move into ⋯, below `Rows` the tools take a second row. Measured with every tool there
 * (Related, Site | Reader, Aa, Ask, Notebook with a count, Open, star, Wider, Details, ⋯) and a
 * title that keeps 10rem, plus about 1rem for longer counts. The stylesheets draw the same lines
 * with container queries (`_preview-head.scss`), keep both in step.
 */
export const PREVIEW_HEAD_WIDTH = {
  Icons: 68,
  Folded: 57,
  Rows: 48,
} as const;
