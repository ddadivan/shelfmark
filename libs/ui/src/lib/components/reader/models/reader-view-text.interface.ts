import type { ReaderSegment } from './reader-segment.interface';

/** The plain text of an article and its segments (`readerViewText`). */
export interface ReaderViewText {
  /** The segments joined by `"\n"`. */
  readonly text: string;
  readonly segments: readonly ReaderSegment[];
}
