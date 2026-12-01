/**
 * How much of a highlight line shows: `Card` (marker, up to two lines of text, the count), `Row`
 * (one line of text, the count) or `Count` (the Headlines row: marker and count only).
 */
export const HIGHLIGHT_LINE_SIZE = {
  Card: 'card',
  Row: 'row',
  Count: 'count',
} as const;
