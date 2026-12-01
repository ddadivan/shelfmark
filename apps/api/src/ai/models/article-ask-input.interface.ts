import type { ArticleAskQuote, ArticleAskTurn } from '@shelfmark/contracts';

/**
 * One "Ask about this article" call (ADR 0063 section 5), provider-neutral. `article` is the stored
 * copy as numbered blocks (`renderArticleBlocks`); the quote and the client-held turns are untrusted
 * data and the provider's prompt builder fences them. Never an id, a URL or a note.
 */
export interface ArticleAskInput {
  /** The copy as `¶N` lines, already capped at `ARTICLE_ASK_LIMIT.ContextCharsMax`. */
  article: string;
  quote: ArticleAskQuote | null;
  history: readonly ArticleAskTurn[];
  question: string;
  /** What is left of the request budget for this call. */
  timeoutMs: number;
}
