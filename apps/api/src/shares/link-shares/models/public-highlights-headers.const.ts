/**
 * Headers of every public highlights response, errors included: never indexed, never followed,
 * never stored by a shared cache (a stopped share must stop working at once).
 */
export const PUBLIC_HIGHLIGHTS_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
} as const;
