/**
 * Why an article question ended that the stream itself never says (web only): the request was
 * refused with 429 (`rate-limited`) or the link has no stored copy to answer from (`no-copy`, 409).
 * Neither was counted.
 */
export const ARTICLE_ASK_CLIENT_REASON = {
  RateLimited: 'rate-limited',
  NoCopy: 'no-copy',
} as const;
