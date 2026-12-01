import type { ARTICLE_ASK_ENTRY_STATE } from './article-ask-entry-state.const';

/** One of `ARTICLE_ASK_ENTRY_STATE`. */
export type ArticleAskEntryState =
  (typeof ARTICLE_ASK_ENTRY_STATE)[keyof typeof ARTICLE_ASK_ENTRY_STATE];
