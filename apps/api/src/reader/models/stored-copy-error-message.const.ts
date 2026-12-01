/** 409 messages of the routes that read the stored copy of a link without ever fetching it. */
export const STORED_COPY_ERROR_MESSAGE = {
  /** No stored copy (never opened in the Reader, failed, or no readable text). */
  NoCopy: 'This link has no saved copy',
} as const;
