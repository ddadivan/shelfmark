import type { ArticleAskQuote } from './article-ask-quote.interface';
import type { ArticleAskTurn } from './article-ask-turn.interface';

/** `POST /api/links/:id/ask` body (SSE answer about the stored copy of one own link). */
export interface ArticleAskRequest {
  /** Trimmed, `ARTICLE_ASK_LIMIT.QuestionMin` to `QuestionMax` characters, no control characters. */
  question: string;
  quote?: ArticleAskQuote;
  /** Earlier turns of the open chat, oldest first, at most `ARTICLE_ASK_LIMIT.HistoryMax`. */
  history: ArticleAskTurn[];
}
