/**
 * `PUT /api/links/:id/share` body: creates the share with a new token or updates the same row.
 * Every id must be an own highlight of the link (else 404); at least one.
 */
export interface UpdateLinkShareRequest {
  highlightIds: string[];
  showNotes: boolean;
  showName: boolean;
  showDigest: boolean;
}
