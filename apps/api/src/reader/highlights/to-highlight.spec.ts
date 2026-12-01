import { HIGHLIGHT_ORIGIN } from '@shelfmark/contracts';
import type { Highlight as HighlightRow } from '../../generated/prisma/client';
import { normalizeNote, toHighlight, toHighlightOrigin } from './to-highlight';

const row: HighlightRow = {
  id: 'h1',
  userId: 'u1',
  linkId: 'l1',
  text: 'passage',
  prefix: '',
  suffix: '',
  startOffset: 4,
  endOffset: 11,
  textHash: 'a'.repeat(64),
  anchored: true,
  note: null,
  origin: 'own',
  fromName: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
};

describe('toHighlight', () => {
  it('maps a row without leaking user, prefix, suffix or hash', () => {
    const body = toHighlight(row, 3);
    expect(body).toEqual({
      id: 'h1',
      linkId: 'l1',
      text: 'passage',
      note: null,
      origin: 'own',
      fromName: null,
      anchored: true,
      startOffset: 4,
      endOffset: 11,
      blockNumber: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
    expect(Object.keys(body)).not.toContain('userId');
  });

  it('gives an orphaned highlight no block number', () => {
    expect(toHighlight({ ...row, anchored: false }, 3).blockNumber).toBeNull();
  });

  it('reads an unknown origin as received (read-only)', () => {
    expect(toHighlightOrigin('own')).toBe(HIGHLIGHT_ORIGIN.Own);
    expect(toHighlightOrigin('whatever')).toBe(HIGHLIGHT_ORIGIN.Received);
  });

  it('trims a note and turns blank into none', () => {
    expect(normalizeNote('  hi ')).toBe('hi');
    expect(normalizeNote('   ')).toBeNull();
    expect(normalizeNote(undefined)).toBeNull();
    expect(normalizeNote(null)).toBeNull();
  });
});
