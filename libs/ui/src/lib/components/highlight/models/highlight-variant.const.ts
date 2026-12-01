/**
 * Look of `ui-highlight`: `Search` marks each match with the sage mark (a title or a note);
 * `Passage` is a match inside a person's own highlight: the whole text stays on the sage and the
 * match is bold and underlined over it.
 */
export const HIGHLIGHT_VARIANT = {
  Search: 'search',
  Passage: 'passage',
} as const;
