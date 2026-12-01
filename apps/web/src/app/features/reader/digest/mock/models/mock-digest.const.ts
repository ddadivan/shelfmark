/**
 * The mock Digest like the API's: a draft takes `DraftMs` (the model is slow, so "Drafting…" shows)
 * and has `Points` points. A goal, link address or title with `ai-fail` makes the draft `failed`
 * (given back), with `ai-quota` the allowance is used (`quota`); an allowance of 0 is `quota` too.
 */
export const MOCK_DIGEST = {
  DraftMs: 900,
  Points: 3,
  /** Characters of a source paragraph a drafted point keeps. */
  PointChars: 140,
} as const;
