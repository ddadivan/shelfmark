/** Ask about this article (`:id` is the link id): `POST`, an SSE stream, `@LongRunning`. */
export const ARTICLE_ASK_ENDPOINT = {
  Ask: '/api/links/:id/ask',
} as const;
