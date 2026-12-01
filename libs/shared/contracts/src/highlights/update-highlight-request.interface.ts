/** `PATCH /api/highlights/:id` body: the note of an own highlight; `null` or blank removes it. */
export interface UpdateHighlightRequest {
  note: string | null;
}
