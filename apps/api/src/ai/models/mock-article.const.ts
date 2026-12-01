/**
 * The mock article model (ADR 0063): deterministic, no network. Question triggers for tests and e2e:
 * `ai-fail` (error before any text), `ai-refuse` (refusal), `ai-cut` (fails after `CutAfterChunks`
 * chunks), `ai-bad-cite` (also cites a block that does not exist). A goal with `ai-fail` or
 * `ai-refuse` fails or is refused the same way for a Digest draft.
 */
export const MOCK_ARTICLE = {
  CutMarker: 'ai-cut',
  BadCiteMarker: 'ai-bad-cite',
  CutAfterChunks: 2,
  /** A block number no copy has. */
  BadBlock: 9999,
  PointsMax: 3,
  PointChars: 120,
} as const;
