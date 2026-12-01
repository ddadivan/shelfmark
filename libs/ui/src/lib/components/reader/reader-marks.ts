import type { ReaderMark } from './models/reader-mark.interface';
import type { ReaderMarkedSpan } from './models/reader-marked-span.interface';
import type { ReaderViewSpan } from './models/reader-view-span.interface';

/** The marks as clean, ordered, non-overlapping ranges (a later mark loses the overlap). */
export function normalizeMarks(marks: readonly ReaderMark[]): ReaderMark[] {
  const sorted = marks
    .filter(
      (mark) =>
        Number.isFinite(mark.start) &&
        Number.isFinite(mark.end) &&
        mark.end > mark.start &&
        mark.start >= 0,
    )
    .toSorted((a, b) => a.start - b.start || a.end - b.end);
  const out: ReaderMark[] = [];
  let cursor = 0;
  for (const mark of sorted) {
    const start = Math.max(mark.start, cursor);
    if (start >= mark.end) {
      continue;
    }
    out.push(start === mark.start ? mark : { ...mark, start });
    cursor = mark.end;
  }
  return out;
}

/**
 * Cuts the spans of one leaf (which starts at `leafStart` in the article text) at the borders of
 * the `marks` (already normalised) and tags each piece with the mark that covers it. Text, links
 * and styles of the pieces are those of their span. A leaf no mark touches comes back as it is.
 */
export function markSpans(
  spans: readonly ReaderViewSpan[],
  leafStart: number,
  marks: readonly ReaderMark[],
): readonly ReaderMarkedSpan[] {
  const length = spans.reduce((sum, span) => sum + span.text.length, 0);
  const leafEnd = leafStart + length;
  const local = marks.filter((mark) => mark.start < leafEnd && mark.end > leafStart);
  if (local.length === 0) {
    return spans;
  }
  const out: ReaderMarkedSpan[] = [];
  let offset = leafStart;
  for (const span of spans) {
    const spanEnd = offset + span.text.length;
    let cursor = offset;
    for (const mark of local) {
      if (mark.end <= cursor || mark.start >= spanEnd) {
        continue;
      }
      const from = Math.max(mark.start, cursor);
      const to = Math.min(mark.end, spanEnd);
      if (from > cursor) {
        out.push({ ...span, text: span.text.slice(cursor - offset, from - offset) });
      }
      out.push({
        ...span,
        text: span.text.slice(from - offset, to - offset),
        mark: { id: mark.id, note: mark.note === true, active: mark.active === true },
      });
      cursor = to;
    }
    if (cursor < spanEnd) {
      out.push({ ...span, text: span.text.slice(cursor - offset) });
    }
    offset = spanEnd;
  }
  return out;
}
