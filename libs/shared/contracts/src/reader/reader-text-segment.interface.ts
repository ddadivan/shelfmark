/**
 * One text leaf of a Reader article in the canonical text (`readerArticleText`): a heading,
 * paragraph, quote, note, code block, image caption, one list item or one table cell.
 */
export interface ReaderTextSegment {
  /** Index of the top-level block the leaf belongs to (0-based). */
  blockIndex: number;
  /** Offset of the first character in the canonical text. */
  start: number;
  /** Offset after the last character in the canonical text (`text.slice(start, end)` is the leaf). */
  end: number;
  /**
   * Where the leaf sits inside its block: `[]` for a block with one leaf, the item indexes from the
   * block's list down to a nested item (`[2, 0]`), or `[row, column]` for a table cell.
   */
  path: readonly number[];
}
