/** One finished turn of an article chat, held by the client and sent back as `history` (data only). */
export interface ArticleAskTurn {
  question: string;
  /** The answer text as streamed, with its `[¶N]` markers. */
  answer: string;
}
