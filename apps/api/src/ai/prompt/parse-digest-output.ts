import { DIGEST_LIMIT, hasControlChars } from '@shelfmark/contracts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Narrows the model's Digest answer (never trusted): an object with a `points` array; strings only,
 * whitespace collapsed, empty ones and ones with control characters dropped, each cut at
 * `DIGEST_LIMIT.PointMax`, at most `PointsMax` kept. `null` when nothing usable is left.
 */
export function parseDigestOutput(output: unknown): string[] | null {
  if (!isRecord(output) || !Array.isArray(output['points'])) return null;
  const points: string[] = [];
  for (const item of output['points'] as unknown[]) {
    if (points.length >= DIGEST_LIMIT.PointsMax) break;
    if (typeof item !== 'string') continue;
    const text = item.replace(/\s+/gu, ' ').trim();
    if (text === '' || hasControlChars(text)) continue;
    points.push(Array.from(text).slice(0, DIGEST_LIMIT.PointMax).join(''));
  }
  return points.length === 0 ? null : points;
}
