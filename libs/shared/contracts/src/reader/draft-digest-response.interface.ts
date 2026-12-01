import type { DigestDraftStatus } from './digest-draft-status.type';
import type { LinkDigest } from './link-digest.interface';

/** Answer of the AI draft: nothing is stored until the person saves it with `PUT`. */
export interface DraftDigestResponse {
  status: DigestDraftStatus;
  /** Present with `ready`. */
  digest?: LinkDigest;
}
