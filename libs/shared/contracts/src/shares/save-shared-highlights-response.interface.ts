/** `POST /api/shared-highlights/:token/save`: the saved link and what was added. */
export interface SaveSharedHighlightsResponse {
  linkId: string;
  /** `true` when the link was new; `false` when the recipient already had the URL. */
  created: boolean;
  /** Received highlights added (repeats are not added again). */
  added: number;
}
