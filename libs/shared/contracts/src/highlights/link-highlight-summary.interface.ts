/** What a card shows of a link's highlights (`LinkResponse.highlights`, `null` when it has none). */
export interface LinkHighlightSummary {
  count: number;
  /** The first passage in reading order, at most `HIGHLIGHT_LIMIT.SummaryFirstMax` characters. */
  first: string | null;
}
