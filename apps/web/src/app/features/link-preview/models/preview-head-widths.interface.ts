/**
 * The widths, in rem, where a preview head moves to its next stage (`Icons`, `Folded`, `Rows`) and,
 * inside the Rows stage, where each button that came back on row 2 folds into ⋯ again, in that
 * order (`RowsWider` first, `RowsAsk` last; 0 never folds). The star always fits row 2.
 */
export interface PreviewHeadWidths {
  readonly Icons: number;
  readonly Folded: number;
  readonly Rows: number;
  readonly RowsWider: number;
  readonly RowsDetails: number;
  readonly RowsAsk: number;
}
