/**
 * How far the link preview head has folded (the panel's width decides, `PreviewNarrowDirective`):
 * `Full` everything with its label on one row; `Icons` Notebook, Open and Related show only their
 * icon (and count); `Folded` Wider, Details, the star and Ask moved into the ⋯ menu; `Rows` the
 * tools moved to a second row. Never a third row.
 */
export const PREVIEW_HEAD_STAGE = {
  Full: 'full',
  Icons: 'icons',
  Folded: 'folded',
  Rows: 'rows',
} as const;
