import type { ReaderTextSegment } from '@shelfmark/contracts';

/**
 * `blockIndex + 1` of the segment that holds `offset` ("Paragraph 5"), the one before it when the
 * offset sits on a separator; `null` without segments.
 */
export function blockNumberAt(
  segments: readonly ReaderTextSegment[],
  offset: number,
): number | null {
  let found: ReaderTextSegment | null = null;
  for (const segment of segments) {
    if (segment.start > offset) {
      break;
    }
    found = segment;
  }
  return found ? found.blockIndex + 1 : null;
}
