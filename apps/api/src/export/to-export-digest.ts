import { DIGEST_KIND, type DigestKind } from '@shelfmark/contracts';

/** A stored Digest kind; anything past the CHECK reads as `key-points`. */
export function toDigestKind(value: string): DigestKind {
  const kinds: readonly string[] = Object.values(DIGEST_KIND);
  return kinds.includes(value) ? (value as DigestKind) : DIGEST_KIND.KeyPoints;
}

/** The stored `points` json as a string list (the CHECK keeps it an array of strings). */
export function toPoints(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}
