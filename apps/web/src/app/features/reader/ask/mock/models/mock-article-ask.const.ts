/**
 * The mock article Ask like the API's stream: `meta` after `MetaMs`, then one word every
 * `ChunkMs`; a failure (`ai-fail`, `ai-refuse`) ends it `FailMs` after `meta`. The question
 * triggers are the ones of `MOCK_AI_URL_MARKER` (`ai-fail`, `ai-refuse`, `ai-quota`).
 */
export const MOCK_ARTICLE_ASK = {
  MetaMs: 250,
  ChunkMs: 30,
  FailMs: 450,
  /** Passages an answer cites at most. */
  CitedMax: 2,
  /** Characters of a cited passage the answer quotes. */
  SentenceMax: 150,
} as const;
