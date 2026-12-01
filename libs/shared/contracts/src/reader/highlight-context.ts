import { HIGHLIGHT_LIMIT } from '../highlights/highlight-limit.const';
import type { HighlightSelector } from '../highlights/highlight-selector.interface';
import type { ReaderText } from './reader-text.interface';

/**
 * The characters around `[start, end)` of the canonical text, at most
 * `HIGHLIGHT_LIMIT.ContextChars` on each side (they may cross a leaf, the separator included).
 */
export function highlightContext(
  text: ReaderText,
  start: number,
  end: number,
): { prefix: string; suffix: string } {
  return {
    prefix: text.text.slice(Math.max(0, start - HIGHLIGHT_LIMIT.ContextChars), start),
    suffix: text.text.slice(end, end + HIGHLIGHT_LIMIT.ContextChars),
  };
}

/**
 * The selector the server stores for a range of the canonical text, or `null` when the range is
 * not a valid passage: not whole numbers, outside the text, empty, longer than
 * `HIGHLIGHT_LIMIT.TextMax`, or only whitespace. The prefix, suffix and hash come from `text`
 * itself, never from the client.
 */
export function buildHighlightSelector(
  text: ReaderText,
  startOffset: number,
  endOffset: number,
): HighlightSelector | null {
  if (!Number.isInteger(startOffset) || !Number.isInteger(endOffset)) return null;
  if (startOffset < 0 || endOffset > text.text.length || startOffset >= endOffset) return null;
  if (endOffset - startOffset > HIGHLIGHT_LIMIT.TextMax) return null;
  const passage = text.text.slice(startOffset, endOffset);
  if (passage.trim() === '') return null;
  return {
    text: passage,
    ...highlightContext(text, startOffset, endOffset),
    startOffset,
    endOffset,
    textHash: text.hash,
  };
}

/**
 * "Paragraph N" of a highlight: `blockIndex + 1` of the leaf that holds `startOffset` (an offset on
 * a separator belongs to the next leaf), `null` when the offset is outside every leaf.
 */
export function highlightBlockNumber(
  text: Pick<ReaderText, 'segments'>,
  startOffset: number,
): number | null {
  const segment = text.segments.find((candidate) => startOffset < candidate.end);
  if (segment === undefined || startOffset < 0) return null;
  return segment.blockIndex + 1;
}
