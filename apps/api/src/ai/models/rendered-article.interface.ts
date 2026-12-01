/** The numbered blocks of a stored copy as the model reads them. */
export interface RenderedArticle {
  /** One `¶N text` line per block that has text, joined with a newline. */
  text: string;
  /** Blocks of the copy, with or without text: the bound of every `¶N` citation. */
  blockCount: number;
  /** Blocks whose text is in `text` (the last one may be cut). */
  sent: number;
  /** Text was left out at `maxChars`. */
  cut: boolean;
}
