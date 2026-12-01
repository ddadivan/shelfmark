import { fixtureText, highlightOf } from '../../../../../testing/highlights-fixture';
import { placeHighlights } from './place-highlights';

const canonical = fixtureText();
const ROT_AT = canonical.text.indexOf('link rot');

describe('placeHighlights', () => {
  it('trusts stored offsets that still hold the passage', () => {
    const [placed] = placeHighlights(
      [highlightOf({ startOffset: ROT_AT, endOffset: ROT_AT + 8 })],
      canonical,
    );
    expect(placed?.range).toEqual({ start: ROT_AT, end: ROT_AT + 8 });
  });

  it('finds the passage again when the offsets are wrong (display only)', () => {
    const [placed] = placeHighlights([highlightOf({ startOffset: 3, endOffset: 11 })], canonical);
    expect(placed?.range).toEqual({ start: ROT_AT, end: ROT_AT + 8 });
  });

  it('leaves a highlight without a range when it is orphaned or not in the text', () => {
    const placed = placeHighlights(
      [
        highlightOf({ id: 'a', anchored: false }),
        highlightOf({ id: 'b', text: 'gone from the page', startOffset: 0, endOffset: 18 }),
      ],
      canonical,
    );
    expect(placed.map((item) => item.range)).toEqual([null, null]);
  });

  it('has no ranges without a canonical text', () => {
    expect(placeHighlights([highlightOf()], null)[0]?.range).toBeNull();
  });
});
