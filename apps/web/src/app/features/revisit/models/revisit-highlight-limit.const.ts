/**
 * How much of a highlight a Revisit card shows (characters): a passage and a note are cut here so
 * every card is as tall as the room the loading page keeps for it (no layout shift).
 */
export const REVISIT_HIGHLIGHT_LIMIT = {
  PassageMax: 110,
  NoteMax: 50,
  /** The article title in the "article · date" line. */
  TitleMax: 28,
} as const;
