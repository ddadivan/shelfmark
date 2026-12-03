/** What the pointer is over while a folder row is dragged. */
export interface TreeMoveHit {
  /** The folder row under (or nearest to) the pointer; `null` when none. */
  readonly rowId: string | null;
  /** The pointer is over the section heading (the top level). */
  readonly heading: boolean;
  /** Pointer position inside the row, `0` (top) to `1` (bottom). */
  readonly rowFraction: number;
  /** The row is an open folder (its children are shown). */
  readonly rowOpen: boolean;
}
