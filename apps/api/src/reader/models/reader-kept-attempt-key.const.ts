/**
 * Key beside the article fields in the stored json: the time (epoch ms) of the last re-extraction
 * that left the older copy in place. It only delays the next attempt by `READER_CACHE.FailedRetryMs`
 * and is gone as soon as a new copy is written (the whole json is replaced).
 */
export const READER_KEPT_ATTEMPT_KEY = 'keptAttemptAt';
