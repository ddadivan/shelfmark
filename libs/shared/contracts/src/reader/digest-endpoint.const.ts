/** Digest routes of an own live link (`:id` is the link id). */
export const DIGEST_ENDPOINT = {
  /** `GET` (`LinkDigest | null`), `PUT` (`PutLinkDigestRequest`) and `DELETE` (204). */
  Digest: '/api/links/:id/digest',
  /** `POST` (`DraftDigestRequest`, `DraftDigestResponse`): an AI draft, counts one Ask question. */
  Draft: '/api/links/:id/digest/draft',
} as const;
