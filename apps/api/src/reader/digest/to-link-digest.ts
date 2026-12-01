import {
  DIGEST_KIND,
  DIGEST_SOURCE,
  type DigestKind,
  type DigestSource,
  type LinkDigest,
} from '@shelfmark/contracts';
import type { LinkDigest as LinkDigestRow } from '../../generated/prisma/client';

const KINDS: readonly string[] = Object.values(DIGEST_KIND);

const isDigestKind = (value: string): value is DigestKind => KINDS.includes(value);

/** A stored kind as the client sees it; a value past the CHECK (never written) reads as key points. */
export function toDigestKind(value: string): DigestKind {
  return isDigestKind(value) ? value : DIGEST_KIND.KeyPoints;
}

/** A stored source; anything but `ai` reads as the person's own. */
export function toDigestSource(value: string): DigestSource {
  return value === DIGEST_SOURCE.Ai ? DIGEST_SOURCE.Ai : DIGEST_SOURCE.User;
}

/** The stored points: strings only (the CHECKs hold, this keeps the type honest). */
export function toDigestPoints(value: unknown): string[] {
  return Array.isArray(value)
    ? (value as unknown[]).filter((item): item is string => typeof item === 'string')
    : [];
}

/** Maps a row to the contract; `quoteIds` are the ids that still exist (filtered by the caller). */
export function toLinkDigest(row: LinkDigestRow, quoteIds: string[]): LinkDigest {
  return {
    kind: toDigestKind(row.kind),
    goal: row.goal,
    points: toDigestPoints(row.points),
    quoteIds,
    source: toDigestSource(row.source),
    updatedAt: row.updatedAt.toISOString(),
  };
}
