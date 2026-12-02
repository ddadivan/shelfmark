/**
 * What the mock library starts with (Reader next): how many highlights each of the first readable
 * links gets, and how many days old they are (several are older than the 30 days Revisit asks
 * for), so every highlight surface shows data in `npm start`.
 */
export const MOCK_HIGHLIGHTS_SEED = {
  /** Highlights of the readable links, in order (every one of them is anchored in its article). */
  Counts: [2, 3, 1, 5, 2, 1, 4, 2, 1],
  /** The readable link (by index) that also has the one orphaned highlight. */
  OrphanAt: 1,
  /** Ages in days, taken in turn. */
  Days: [1, 2, 6, 12, 35, 41, 49, 58, 66, 74, 88, 102],
  /** A highlight is a whole sentence of the article this many characters long, at least. */
  SentenceMin: 36,
  SentenceMax: 200,
} as const;
