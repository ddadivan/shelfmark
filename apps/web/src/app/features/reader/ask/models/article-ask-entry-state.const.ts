/**
 * Where one article question stands: text is `streaming`, the answer is `done` (also when stopped
 * or cut), the day or month `limit` is used, or it ended with an `error`.
 */
export const ARTICLE_ASK_ENTRY_STATE = {
  Streaming: 'streaming',
  Done: 'done',
  Limit: 'limit',
  Error: 'error',
} as const;
