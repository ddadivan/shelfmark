import type { AskErrorReason } from '@shelfmark/contracts';
import type { ARTICLE_ASK_CLIENT_REASON } from './article-ask-client-reason.const';

/** Why an article question ended with an error: the stream's reason or a web-only one. */
export type ArticleAskReason =
  AskErrorReason | (typeof ARTICLE_ASK_CLIENT_REASON)[keyof typeof ARTICLE_ASK_CLIENT_REASON];
