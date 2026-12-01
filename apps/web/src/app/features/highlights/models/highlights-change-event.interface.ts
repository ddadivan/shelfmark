/**
 * What a change of a link's highlights left behind (the Reader made or removed one): the link's
 * new summary, as `LinkResponse.highlights` has it (`count` 0 means none).
 */
export interface HighlightsChangeEvent {
  linkId: string;
  count: number;
  /** The first passage in reading order, at most `HIGHLIGHT_LIMIT.SummaryFirstMax` characters. */
  first: string | null;
}
