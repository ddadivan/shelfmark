import type { ArticleAskQuote, ArticleAskTurn, AskAllowance } from '@shelfmark/contracts';
import type { StreamingSegment } from '@shelfmark/ui';
import type { ArticleAskEntryState } from './article-ask-entry-state.type';
import type { ArticleAskReason } from './article-ask-reason.type';

/** One question of the article chat and its answer. */
export interface ArticleAskEntry {
  readonly id: number;
  readonly question: string;
  /** The passage the question was about ("About: ..."), `null` without one. */
  readonly quote: ArticleAskQuote | null;
  readonly state: ArticleAskEntryState;
  /** The answer so far: text and `¶N` citations (`cite` is the block number) in reading order. */
  readonly segments: readonly StreamingSegment[];
  /** The turn the server wrote (`done.turn`), sent back as history; `null` until done. */
  readonly turn: ArticleAskTurn | null;
  /** The answer was cut (cap, deadline, failure after text) or stopped. */
  readonly truncated: boolean;
  /** Why it ended with `error` or `limit`. */
  readonly reason: ArticleAskReason | null;
  /** The limit line's allowance (`limit`), `null` otherwise. */
  readonly allowance: AskAllowance | null;
  /** The error event says the question was counted (rare: the refund failed); "Try again" is then not offered. */
  readonly counted: boolean;
}
