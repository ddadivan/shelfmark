import type { AiBackfillState, AiSettings } from '@shelfmark/contracts';

/** The `ai_settings` row of a user as the services read it (defaults when there is no row). */
export interface StoredAiSettings {
  settings: AiSettings;
  enabledAt: Date | null;
  introSeenAt: Date | null;
  announcementSeenAt: Date | null;
  /**
   * AI is on but the person never decided (`enabledAt` unset) and the informational notice is not
   * seen yet (ADR 0063 section 7): nothing runs in the background (save jobs, embeddings, the import
   * pass) until it is marked seen. What the person asks for in the app (Ask, Tidy, drafts they
   * request, clean-up, a started backfill) is not held: the notice shows there.
   */
  noticePending: boolean;
  backfillState: AiBackfillState;
  backfillTotal: number;
  backfillDone: number;
  backfillUsed: number;
  /** The last failed embed call (search by meaning), cleared by a success. */
  embedFailedAt: Date | null;
}
