import type { DigestKind } from './digest-kind.type';
import type { DigestSource } from './digest-source.type';

/** The Digest of a link (Notebook › Digest): points the person kept, with quotes from highlights. */
export interface LinkDigest {
  kind: DigestKind;
  /** The reader's goal; `''` unless `kind` is `goal`. */
  goal: string;
  /** At most `DIGEST_LIMIT.PointsMax` items of at most `PointMax` characters. */
  points: string[];
  /** Ids of own highlights quoted; filtered on read against the live highlights of the link. */
  quoteIds: string[];
  source: DigestSource;
  updatedAt: string;
}
