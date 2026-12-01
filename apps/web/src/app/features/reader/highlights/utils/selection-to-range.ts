import { HIGHLIGHT_LIMIT, HIGHLIGHT_ORIGIN, type ReaderText } from '@shelfmark/contracts';
import { SELECTION_FAILURE } from '../models/selection-failure.const';
import type { PlacedHighlight } from '../models/placed-highlight.interface';
import type { SelectionMapping } from '../models/selection-mapping.type';

/** What `ui-reader` reports for a selection (`ReaderSelection` without the box). */
interface SelectedText {
  start: number;
  end: number;
  text: string;
}

/** The occurrence of `text` closest to `near`, or -1. */
function nearest(haystack: string, text: string, near: number): number {
  let best = -1;
  let from = haystack.indexOf(text);
  while (from !== -1) {
    if (best === -1 || Math.abs(from - near) < Math.abs(best - near)) {
      best = from;
    }
    from = haystack.indexOf(text, from + 1);
  }
  return best;
}

/**
 * Maps a selection reported by `ui-reader` (offsets into its own text, which is meant to equal the
 * canonical text) onto the canonical text of the copy (ADR 0063 section 1) and builds the create
 * request. The server accepts only `canonical.slice(start, end) === text`, so that is checked here
 * first; when the reader's offsets disagree, the same passage nearest to them is used, else the
 * selection is `Stale`. A range that touches an existing highlight is refused with that
 * highlight's id (`Overlap`), so the feature can show it instead.
 */
export function selectionToRange(
  selection: SelectedText,
  canonical: ReaderText,
  placed: readonly PlacedHighlight[],
): SelectionMapping {
  const text = selection.text;
  if (text.trim() === '') {
    return { ok: false, reason: SELECTION_FAILURE.Empty, overlapId: null };
  }
  if (text.length > HIGHLIGHT_LIMIT.TextMax) {
    return { ok: false, reason: SELECTION_FAILURE.TooLong, overlapId: null };
  }
  let start = selection.start;
  if (canonical.text.slice(start, start + text.length) !== text) {
    start = nearest(canonical.text, text, selection.start);
    if (start === -1) {
      return { ok: false, reason: SELECTION_FAILURE.Stale, overlapId: null };
    }
  }
  const end = start + text.length;
  const overlap = placed.find(
    ({ highlight, range }) =>
      range !== null &&
      highlight.origin === HIGHLIGHT_ORIGIN.Own &&
      start < range.end &&
      range.start < end,
  );
  if (overlap) {
    return { ok: false, reason: SELECTION_FAILURE.Overlap, overlapId: overlap.highlight.id };
  }
  return { ok: true, request: { startOffset: start, endOffset: end, text } };
}
