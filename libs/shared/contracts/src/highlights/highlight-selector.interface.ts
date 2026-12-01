/**
 * The stored anchor of a highlight (W3C TextQuoteSelector + TextPositionSelector over the
 * canonical article text, ADR 0063 section 1). `text` is authoritative; the offsets and the hash
 * only say where it was last found.
 */
export interface HighlightSelector {
  /** The exact passage, 1 to `HIGHLIGHT_LIMIT.TextMax` characters. */
  text: string;
  /** Up to `HIGHLIGHT_LIMIT.ContextChars` characters before the passage. */
  prefix: string;
  /** Up to `HIGHLIGHT_LIMIT.ContextChars` characters after the passage. */
  suffix: string;
  startOffset: number;
  endOffset: number;
  /** `ReaderText.hash` of the canonical text the offsets refer to. */
  textHash: string;
}
