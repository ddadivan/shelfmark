import type { AskStopReason } from './ask-stop-reason.type';
import type { AskUsageTokens } from './ask-usage-tokens.interface';

/**
 * One piece of an article answer: text as it arrives, then exactly one `end` (why it stopped and the
 * token counts, for the logs) or one `error`. No tools, so no tool chunks.
 */
export type ArticleAskChunk =
  | { type: 'text'; text: string }
  | { type: 'end'; stopReason: AskStopReason; usage: AskUsageTokens }
  | { type: 'error'; retryable: boolean };
