import type { ArticleAskQuote, ArticleAskTurn } from '@shelfmark/contracts';
import type { RenderedArticle } from '../../../ai/models/rendered-article.interface';

/**
 * A checked article question, ready to stream: the link exists and is the session user's, the copy
 * is stored, the history and quote are within their limits. Holds no id of the user or the link.
 */
export interface ArticleAskPlan {
  question: string;
  quote: ArticleAskQuote | null;
  history: readonly ArticleAskTurn[];
  article: RenderedArticle;
}
