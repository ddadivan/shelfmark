import type { DigestKind } from '../reader/digest-kind.type';

/** The Digest on the public highlights page, only while the owner's "Show my digest" is on. */
export interface PublicDigest {
  kind: DigestKind;
  goal: string;
  points: string[];
}
