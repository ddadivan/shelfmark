/**
 * The 409 messages of the draft route that are not in the contracts (`apps/api` keeps them in
 * `DIGEST_ERROR_MESSAGE.Busy` and `STORED_COPY_ERROR_MESSAGE.NoCopy`): the web reads them to tell
 * "another question is running" from "no saved copy". Keep in step with the API.
 */
export const DIGEST_CONFLICT_MESSAGE = {
  Busy: 'Another question is still running',
  NoCopy: 'This link has no saved copy',
} as const;
