/** A passage the person selected before asking ("About: ..."). */
export interface ArticleAskQuote {
  /** At most `ARTICLE_ASK_LIMIT.QuoteMax` characters. */
  text: string;
  /**
   * `blockIndex + 1` of the passage's first leaf: a positive whole number (the server also bounds
   * it by the number of blocks of the stored copy).
   */
  blockNumber: number;
}
