import type { ReaderTextSegment } from './reader-text-segment.interface';

/**
 * The canonical text of a Reader article (ADR 0063 section 1): every text leaf in reading order,
 * joined with `READER_TEXT_SEPARATOR`. Highlight offsets refer to `text`; web and api build it
 * with the same function, so a selection in the page maps to the offsets the server checks.
 */
export interface ReaderText {
  text: string;
  /** Leaves in reading order, never empty text, `end` of one is before `start` of the next. */
  segments: ReaderTextSegment[];
  /** SHA-256 (lowercase hex, 64 characters) of `text`: tells that a stored offset is still valid. */
  hash: string;
}
