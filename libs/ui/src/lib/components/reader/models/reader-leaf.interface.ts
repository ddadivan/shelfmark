import type { ReaderMarkedSpan } from './reader-marked-span.interface';

/** One text leaf of a block, ready to draw: its offset in the article text and its spans. */
export interface ReaderLeaf {
  /** Offset of the leaf in the article text; `null` for a leaf with no text. */
  readonly start: number | null;
  readonly spans: readonly ReaderMarkedSpan[];
}
