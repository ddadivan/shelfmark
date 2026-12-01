import type { ArticleAskQuote } from '@shelfmark/contracts';
import type { ArticleAskEntry } from './article-ask-entry.interface';

/** The article chat of the Link page's Notebook. */
export interface ArticleAskState {
  /** The link the chat is about; `null` when no article is open. */
  linkId: string | null;
  entries: ArticleAskEntry[];
  /** The selected passage the next question is about, `null` without one. */
  quote: ArticleAskQuote | null;
}
