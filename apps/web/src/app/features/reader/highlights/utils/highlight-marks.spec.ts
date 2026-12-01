import { fixtureText, highlightOf } from '../../../../../testing/highlights-fixture';
import { highlightMarks, highlightNotes } from './highlight-marks';
import { placeHighlights } from './place-highlights';

const canonical = fixtureText();
const ROT_AT = canonical.text.indexOf('link rot');
const placed = placeHighlights(
  [
    highlightOf({ id: 'a', note: 'Why it matters', startOffset: ROT_AT, endOffset: ROT_AT + 8 }),
    highlightOf({ id: 'orphan', anchored: false, note: 'Old' }),
  ],
  canonical,
);

describe('highlight marks', () => {
  it('paints only highlights that have a range, dotted when they have a note', () => {
    expect(highlightMarks(placed, 'a')).toEqual([
      { id: 'a', start: ROT_AT, end: ROT_AT + 8, note: true, active: true },
    ]);
    expect(highlightMarks(placed, null)[0]?.active).toBe(false);
  });

  it('hangs a note beside the block the highlight ends in', () => {
    expect(highlightNotes(placed, canonical, null)).toEqual([
      { id: 'a', blockIndex: 1, text: 'Why it matters', active: false },
    ]);
    expect(highlightNotes(placed, null, null)).toEqual([]);
  });
});
