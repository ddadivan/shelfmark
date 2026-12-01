import { createHash } from 'node:crypto';

/**
 * The idempotency key of a Save to my shelf: the same recipient and normalized address always give
 * the same UUID, so two parallel saves of one page end in one link (the unique `(user, key)`
 * index). `salt` gives a fresh key when the first one belongs to a link that was trashed or whose
 * address was edited since. Not secret; it only has to be stable and well formed.
 */
export function sharedSaveKey(userId: string, normalizedUrl: string, salt = ''): string {
  const hex = createHash('sha256')
    .update(`shared-save\n${userId}\n${normalizedUrl}\n${salt}`)
    .digest('hex');
  const variant = ((parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
