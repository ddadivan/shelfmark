/**
 * A note shown beside the block it belongs to: in the right margin from a wide reader (80rem
 * and up), below the block on narrower ones. Plain text.
 */
export interface ReaderMarginNote {
  readonly id: string;
  /** Top-level block (0-based, as in `blocks`) the note's highlight ends in. */
  readonly blockIndex: number;
  readonly text: string;
  /** The note of the highlight in focus. */
  readonly active?: boolean;
}
