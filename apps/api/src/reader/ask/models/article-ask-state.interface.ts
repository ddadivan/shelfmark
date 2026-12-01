import type { AiTier } from '@shelfmark/contracts';

/** What one article question has done so far, for the fail paths: tier, the counted day, the call. */
export interface ArticleAskState {
  tier: AiTier | null;
  /** The UTC day the question was reserved on; `null` before the reserve. */
  day: string | null;
  refunded: boolean;
  /** The model call has started (from then on a dropped connection still counts). */
  providerStarted: boolean;
}
