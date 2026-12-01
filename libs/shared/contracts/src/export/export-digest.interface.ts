import type { DigestKind } from '../reader/digest-kind.type';

/** The Digest of a link in the JSON export. */
export interface ExportDigest {
  kind: DigestKind;
  goal: string;
  points: string[];
  updatedAt: string;
}
