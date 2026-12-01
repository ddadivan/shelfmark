import type { PutLinkDigestRequest } from '@shelfmark/contracts';

/** Unsaved Digest edits of a link the person left: what Save would have stored. */
export interface DigestDiscard {
  linkId: string;
  request: PutLinkDigestRequest;
}
