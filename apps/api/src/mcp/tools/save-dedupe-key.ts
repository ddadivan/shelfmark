import { createHash } from 'node:crypto';

/**
 * The idempotency key of a `save_link` call: the same user and normalized address inside the same
 * `windowMs` bucket always give the same UUID, so two parallel calls with one address end in one
 * link (the unique `(user, key)` index). `salt` gives a fresh key when the first one belongs to a
 * link that was trashed meanwhile. Not secret; it only has to be stable and well formed.
 */
export function saveDedupeKey(
  userId: string,
  normalizedUrl: string,
  now: Date,
  windowMs: number,
  salt = '',
): string {
  const bucket = Math.floor(now.getTime() / windowMs);
  const hex = createHash('sha256')
    .update(`mcp-save\n${userId}\n${normalizedUrl}\n${bucket}\n${salt}`)
    .digest('hex');
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
