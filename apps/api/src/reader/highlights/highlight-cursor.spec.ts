import { BadRequestException } from '@nestjs/common';
import { PAGE_LIMIT } from '@shelfmark/contracts';
import { decodeHighlightCursor, encodeHighlightCursor, isIsoTime } from './highlight-cursor';

const ID = '0193a3a0-0000-7000-8000-000000000001';
const raw = (value: unknown): string =>
  Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');

describe('highlight cursor', () => {
  it('round-trips for the sort it was issued for', () => {
    const text = encodeHighlightCursor({ s: 'newest', k: '2026-01-01T00:00:00.000Z', id: ID });
    expect(decodeHighlightCursor(text, 'newest')).toEqual({
      v: 1,
      s: 'newest',
      k: '2026-01-01T00:00:00.000Z',
      id: ID,
    });
  });

  it.each([
    ['not base64 json', '!!!'],
    ['an array', raw([1])],
    ['another version', raw({ v: 2, s: 'newest', k: 'a', id: ID })],
    ['another sort', raw({ v: 1, s: 'article', k: 'a', id: ID })],
    ['a bad id', raw({ v: 1, s: 'newest', k: 'a', id: 'nope' })],
    ['a missing key', raw({ v: 1, s: 'newest', id: ID })],
    ['too long', 'a'.repeat(PAGE_LIMIT.CursorMax + 1)],
  ])('rejects %s with a 400', (_, text) => {
    expect(() => decodeHighlightCursor(text, 'newest')).toThrow(BadRequestException);
  });

  it('tells an ISO instant from other text', () => {
    expect(isIsoTime('2026-01-01T00:00:00.000Z')).toBe(true);
    expect(isIsoTime('2026-01-01')).toBe(false);
    expect(isIsoTime('nope')).toBe(false);
  });
});
