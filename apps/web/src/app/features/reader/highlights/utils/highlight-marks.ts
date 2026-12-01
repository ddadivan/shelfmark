import type { ReaderText } from '@shelfmark/contracts';
import type { ReaderMarginNote, ReaderMark } from '@shelfmark/ui';
import type { PlacedHighlight } from '../models/placed-highlight.interface';

/** The marks `ui-reader` paints: every highlight that has a range in the copy. */
export function highlightMarks(
  placed: readonly PlacedHighlight[],
  activeId: string | null,
): ReaderMark[] {
  return placed.flatMap(({ highlight, range }) =>
    range
      ? [
          {
            id: highlight.id,
            start: range.start,
            end: range.end,
            note: highlight.note !== null,
            active: highlight.id === activeId,
          },
        ]
      : [],
  );
}

/** The notes beside their block: the block the highlight ends in (as `ui-reader` expects). */
export function highlightNotes(
  placed: readonly PlacedHighlight[],
  canonical: ReaderText | null,
  activeId: string | null,
): ReaderMarginNote[] {
  if (!canonical) {
    return [];
  }
  return placed.flatMap(({ highlight, range }) => {
    if (!range || highlight.note === null) {
      return [];
    }
    const last = range.end - 1;
    const segment = canonical.segments.findLast((item) => item.start <= last);
    return segment
      ? [
          {
            id: highlight.id,
            blockIndex: segment.blockIndex,
            text: highlight.note,
            active: highlight.id === activeId,
          },
        ]
      : [];
  });
}
