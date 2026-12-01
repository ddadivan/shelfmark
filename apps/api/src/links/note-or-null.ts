/** `null` and blank text both mean "no note". */
export function noteOrNull(note: string | null | undefined): string | null {
  return note === undefined || note === null || note.trim() === '' ? null : note;
}
