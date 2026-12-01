/** The search words as a list (white space separates them), for `ui-highlight` and client matching. */
export function highlightWords(q: string): string[] {
  return q.split(/\s+/).filter((word) => word !== '');
}

/** Every word is in the passage or the note, case-insensitively (the API's rule). */
export function matchesWords(text: string, note: string | null, words: readonly string[]): boolean {
  const haystack = `${text}\n${note ?? ''}`.toLowerCase();
  return words.every((word) => haystack.includes(word.toLowerCase()));
}
