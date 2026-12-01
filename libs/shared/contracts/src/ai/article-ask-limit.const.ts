/** Limits of "Ask about this article" (ADR 0063 section 5). */
export const ARTICLE_ASK_LIMIT = {
  QuestionMin: 3,
  QuestionMax: 500,
  QuoteMax: 500,
  HistoryMax: 10,
  /** One earlier answer in `history`, at most this many characters. */
  AnswerMax: 4000,
  /** All questions and answers of `history` together, at most this many characters. */
  HistoryCharsMax: 20000,
  /** Characters of the stored copy sent to the model (numbered blocks), the rest is cut. */
  ContextCharsMax: 40000,
} as const;
