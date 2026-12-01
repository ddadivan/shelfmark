import type { HighlightAnchorResult } from '../highlights/highlight-anchor-result.interface';
import type { HighlightSelector } from '../highlights/highlight-selector.interface';
import { normalizeReaderText, type NormalizedReaderText } from './normalize-reader-text';
import type { ReaderText } from './reader-text.interface';

/** Occurrences looked at per search: a page of one repeated character cannot make this quadratic. */
const MAX_CANDIDATES = 5000;

interface Candidate {
  start: number;
  end: number;
  score: number;
  distance: number;
}

function commonSuffixLength(haystack: string, end: number, wanted: string): number {
  let length = 0;
  while (
    length < wanted.length &&
    length < end &&
    haystack.charAt(end - 1 - length) === wanted.charAt(wanted.length - 1 - length)
  ) {
    length += 1;
  }
  return length;
}

function commonPrefixLength(haystack: string, from: number, wanted: string): number {
  let length = 0;
  while (
    length < wanted.length &&
    from + length < haystack.length &&
    haystack.charAt(from + length) === wanted.charAt(length)
  ) {
    length += 1;
  }
  return length;
}

/**
 * The first `MAX_CANDIDATES` occurrences of `needle` (overlapping ones too), the best by context,
 * then by distance, then the first.
 */
function bestOccurrence(
  haystack: string,
  needle: string,
  prefix: string,
  suffix: string,
  hint: number,
): { start: number; end: number } | null {
  if (needle === '') return null;
  let best: Candidate | null = null;
  let from = haystack.indexOf(needle);
  let seen = 0;
  while (from !== -1 && seen < MAX_CANDIDATES) {
    seen += 1;
    const end = from + needle.length;
    const candidate: Candidate = {
      start: from,
      end,
      score: commonSuffixLength(haystack, from, prefix) + commonPrefixLength(haystack, end, suffix),
      distance: Math.abs(from - hint),
    };
    if (
      best === null ||
      candidate.score > best.score ||
      (candidate.score === best.score && candidate.distance < best.distance)
    ) {
      best = candidate;
    }
    from = haystack.indexOf(needle, from + 1);
  }
  return best === null ? null : { start: best.start, end: best.end };
}

/**
 * Finds a highlight in an article's canonical text (ADR 0063 section 1), in four steps:
 *
 * 1. the hash of the text equals `textHash` and the stored range still holds `text`: as stored;
 * 2. every exact occurrence of `text`: the one with the longest matching prefix and suffix wins,
 *    ties go to the one nearest the stored `startOffset`;
 * 3. the same search on a folded form (NFC, whitespace runs, typographic quotes and dashes),
 *    mapped back to original offsets;
 * 4. otherwise orphaned (`anchored: false`, the stored offsets echoed back). No fuzzy matching: a
 *    page that changed meaning must not get a mark on the wrong words.
 *
 * `fold` gives the folded form of `text` for step 3; a caller that resolves many highlights against
 * one text passes a memoised function so the text is folded once, and only when a highlight needs it.
 *
 * Pure: used by the server when it writes a new copy and by the web to verify before painting.
 */
export function resolveHighlightAnchor(
  text: ReaderText,
  selector: HighlightSelector,
  fold: () => NormalizedReaderText = () => normalizeReaderText(text.text),
): HighlightAnchorResult {
  const stored = { startOffset: selector.startOffset, endOffset: selector.endOffset };
  if (
    text.hash === selector.textHash &&
    selector.startOffset >= 0 &&
    selector.endOffset <= text.text.length &&
    text.text.slice(selector.startOffset, selector.endOffset) === selector.text
  ) {
    return { anchored: true, ...stored };
  }

  const exact = bestOccurrence(
    text.text,
    selector.text,
    selector.prefix,
    selector.suffix,
    selector.startOffset,
  );
  if (exact !== null) {
    return { anchored: true, startOffset: exact.start, endOffset: exact.end };
  }

  const folded = fold();
  const hint = folded.starts.findIndex((start) => start >= selector.startOffset);
  const match = bestOccurrence(
    folded.text,
    normalizeReaderText(selector.text).text,
    normalizeReaderText(selector.prefix).text,
    normalizeReaderText(selector.suffix).text,
    hint === -1 ? folded.text.length : hint,
  );
  if (match !== null) {
    return {
      anchored: true,
      startOffset: folded.starts[match.start],
      endOffset: folded.ends[match.end - 1],
    };
  }
  return { anchored: false, ...stored };
}
