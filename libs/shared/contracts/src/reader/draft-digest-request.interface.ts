import type { DigestKind } from './digest-kind.type';

/** `POST /api/links/:id/digest/draft` body. */
export interface DraftDigestRequest {
  kind: DigestKind;
  /** The reader's goal, up to `DIGEST_LIMIT.GoalMax`; used with `kind` `goal`. */
  goal?: string;
}
