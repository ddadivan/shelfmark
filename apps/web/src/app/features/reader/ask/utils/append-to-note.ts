/**
 * The link note with `text` added at its end, after a blank line (an empty note becomes the text).
 * Never replaces what the note says; the caller checks the result against `LINK_LIMIT.NoteMax`.
 */
export function appendToNote(note: string | null, text: string): string {
  const added = text.trim();
  const current = (note ?? '').trimEnd();
  return current === '' ? added : `${current}\n\n${added}`;
}
