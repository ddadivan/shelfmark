import { HIGHLIGHT_LIMIT } from '@shelfmark/contracts';
import { fixtureText, highlightOf } from '../../../../../testing/highlights-fixture';
import { SELECTION_FAILURE } from '../models/selection-failure.const';
import { placeHighlights } from './place-highlights';
import { selectionToRange } from './selection-to-range';

const canonical = fixtureText();
const ROT = 'link rot';
const ROT_AT = canonical.text.indexOf(ROT);

describe('selectionToRange', () => {
  it('builds the create request from the reader offsets', () => {
    const result = selectionToRange(
      { start: ROT_AT, end: ROT_AT + ROT.length, text: ROT },
      canonical,
      [],
    );
    expect(result).toEqual({
      ok: true,
      request: { startOffset: ROT_AT, endOffset: ROT_AT + ROT.length, text: ROT },
    });
  });

  it('uses the same passage nearest to the reported offsets when they disagree', () => {
    const result = selectionToRange(
      { start: ROT_AT + 3, end: ROT_AT + 11, text: ROT },
      canonical,
      [],
    );
    expect(result).toMatchObject({ ok: true, request: { startOffset: ROT_AT } });
  });

  it('is stale when the text is nowhere in the copy', () => {
    expect(selectionToRange({ start: 0, end: 5, text: 'Not here' }, canonical, [])).toEqual({
      ok: false,
      reason: SELECTION_FAILURE.Stale,
      overlapId: null,
    });
  });

  it('refuses whitespace and a passage over the limit', () => {
    expect(selectionToRange({ start: 0, end: 2, text: '  ' }, canonical, [])).toMatchObject({
      reason: SELECTION_FAILURE.Empty,
    });
    const long = 'x'.repeat(HIGHLIGHT_LIMIT.TextMax + 1);
    expect(
      selectionToRange({ start: 0, end: long.length, text: long }, canonical, []),
    ).toMatchObject({ reason: SELECTION_FAILURE.TooLong });
  });

  it('refuses a range that touches an own highlight and names it', () => {
    const placed = placeHighlights(
      [highlightOf({ id: 'own', text: ROT, startOffset: ROT_AT, endOffset: ROT_AT + ROT.length })],
      canonical,
    );
    const text = 'call this link';
    const start = canonical.text.indexOf(text);
    expect(selectionToRange({ start, end: start + text.length, text }, canonical, placed)).toEqual({
      ok: false,
      reason: SELECTION_FAILURE.Overlap,
      overlapId: 'own',
    });
    // A neighbour that only shares an edge is fine.
    const next = ' The direction';
    const nextStart = ROT_AT + ROT.length + 1;
    expect(
      selectionToRange(
        { start: nextStart, end: nextStart + next.length - 1, text: next.trim() },
        canonical,
        placed,
      ).ok,
    ).toBe(true);
  });
});
