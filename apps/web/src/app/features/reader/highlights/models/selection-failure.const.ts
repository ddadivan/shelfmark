/** Why a selection cannot become a highlight. */
export const SELECTION_FAILURE = {
  /** The text at the reported offsets is not the selected text (the copy changed or differs). */
  Stale: 'stale',
  /** The passage is longer than `HIGHLIGHT_LIMIT.TextMax`. */
  TooLong: 'tooLong',
  /** The range touches a highlight the person already has. */
  Overlap: 'overlap',
  /** Nothing but whitespace. */
  Empty: 'empty',
} as const;
