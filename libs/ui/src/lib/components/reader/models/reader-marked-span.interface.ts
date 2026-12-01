import type { ReaderSpanMark } from './reader-span-mark.interface';
import type { ReaderViewSpan } from './reader-view-span.interface';

/** A `ReaderViewSpan` cut at highlight boundaries; `mark` is set where a highlight covers it. */
export interface ReaderMarkedSpan extends ReaderViewSpan {
  readonly mark?: ReaderSpanMark | null;
}
