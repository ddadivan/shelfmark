/** A passage the person selected before asking ("About: ..."). */
export interface ArticleAskQuote {
  /** At most `ARTICLE_ASK_LIMIT.QuoteMax` characters. */
  text: string;
  /** `blockIndex + 1` of the passage's first leaf. */
  blockNumber: number;
}
