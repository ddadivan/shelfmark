import type { SaveSharedHighlightsResponse } from '@shelfmark/contracts';

/** A finished "Save to my shelf": which page it was for and what the API answered. */
export interface SharedSaveResult extends SaveSharedHighlightsResponse {
  token: string;
}
