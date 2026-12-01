/** What a card or a row shows of a link's highlights: the first passage, the count and the screen reader text. */
export interface HighlightLineView {
  /** The first passage in reading order, plain text. */
  readonly text: string;
  /** All highlights of the link (the number shows from 2). */
  readonly count: number;
  /** Visually hidden text, translated: "3 highlights. First: ...". */
  readonly label: string;
}
