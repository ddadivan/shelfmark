/**
 * `POST /api/links/:id/highlights` body. The server rebuilds the canonical text of the stored copy
 * and accepts only when `canonical.slice(startOffset, endOffset) === text` (else 409 `Stale`); it
 * computes prefix, suffix and hash itself.
 */
export interface CreateHighlightRequest {
  startOffset: number;
  endOffset: number;
  /** The selected passage, 1 to `HIGHLIGHT_LIMIT.TextMax` characters. */
  text: string;
  /** Trimmed by the server, blank = none, no control characters, at most `HIGHLIGHT_LIMIT.NoteMax`. */
  note?: string | null;
}
