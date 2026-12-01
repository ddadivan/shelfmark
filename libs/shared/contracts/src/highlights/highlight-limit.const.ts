/**
 * Limits of highlights (ADR 0063): the passage and the note, the characters of context kept on
 * each side of a passage, the caps per link and per user (counted under a per-user advisory lock),
 * the page size of lists and the Revisit group (random highlights at least `RevisitMinAgeDays`
 * old).
 */
export const HIGHLIGHT_LIMIT = {
  TextMax: 2000,
  NoteMax: 2000,
  ContextChars: 32,
  PerLinkMax: 300,
  PerUserMax: 20000,
  ListPageMax: 50,
  RevisitCount: 3,
  RevisitMinAgeDays: 30,
  /** Ids a Revisit request may exclude (the ones shown so far, "Show others" many times). */
  RevisitExcludeMax: 200,
  /** A link summary quotes at most this many characters of the first passage. */
  SummaryFirstMax: 300,
} as const;
