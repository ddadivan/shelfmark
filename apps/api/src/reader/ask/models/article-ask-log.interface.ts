import type { AskUsageTokens } from '../../../ai/models/ask-usage-tokens.interface';

/** What one article question did, for its log line: counts only, never text. */
export interface ArticleAskLog {
  outcome: string;
  /** History turns sent back by the client. */
  history: number;
  /** Blocks of the copy and blocks sent to the model. */
  blocks: number;
  sent: number;
  cited: number;
  tokens: AskUsageTokens;
}
