/**
 * Limits of the transaction that stores a copy and re-anchors its highlights (up to 300 resolves
 * on a large article): Prisma's 5 s default would roll the copy write back, so `timeout` is
 * explicit; `maxWait` is how long it may wait for a pooled connection.
 */
export const READER_STORE_TRANSACTION = {
  timeout: 30_000,
  maxWait: 10_000,
} as const;
