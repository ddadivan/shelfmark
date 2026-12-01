/** One text leaf of the article text: where it sits in the blocks and in the joined text. */
export interface ReaderSegment {
  /** Top-level block, 0-based. */
  readonly blockIndex: number;
  /** Place inside the block: `''`, a list item (`'0'`, `'0.1'`) or a table cell (`'1.2'`). */
  readonly path: string;
  /** Offset of the leaf in the article text (inclusive). */
  readonly start: number;
  /** End offset (exclusive). */
  readonly end: number;
  readonly text: string;
}
