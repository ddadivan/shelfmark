import type { PublicHighlightsResponse } from '@shelfmark/contracts';

/** State of `SharedHighlightsStore`: the public page of one token. */
export interface SharedHighlightsState {
  token: string | null;
  page: PublicHighlightsResponse | null;
  loading: boolean;
  /** The one answer for a missing, malformed or stopped share. */
  notFound: boolean;
  failed: boolean;
}
