import { DIGEST_KIND, type DigestKind, type PublicDigest } from '@shelfmark/contracts';

const KINDS: readonly string[] = Object.values(DIGEST_KIND);

function isDigestKind(value: string): value is DigestKind {
  return KINDS.includes(value);
}

/**
 * The Digest as a public page shows it: kind, goal and the point texts, nothing else (no quote
 * ids, source or time). A row the CHECKs would have refused, or an unknown kind, is no Digest.
 */
export function toPublicDigest(row: {
  kind: string;
  goal: string;
  points: unknown;
}): PublicDigest | null {
  if (!isDigestKind(row.kind) || !Array.isArray(row.points)) return null;
  const points = row.points.filter((point): point is string => typeof point === 'string');
  return { kind: row.kind, goal: row.goal, points };
}
