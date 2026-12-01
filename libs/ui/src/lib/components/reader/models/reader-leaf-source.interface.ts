import type { ReaderViewSpan } from './reader-view-span.interface';

/** A text leaf of a block with its unmarked spans (`readerViewLeaves`). */
export interface ReaderLeafSource {
  readonly blockIndex: number;
  readonly path: string;
  readonly spans: readonly ReaderViewSpan[];
}
