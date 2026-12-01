import { SHARE_LIMIT } from '@shelfmark/contracts';

/** A 22-character base64url token (128 random bits), like the API's. */
export function mockShareToken(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(SHARE_LIMIT.TokenBytes));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
