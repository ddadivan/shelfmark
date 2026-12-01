import { ARTICLE_ASK_LIMIT } from '@shelfmark/contracts';
import { fixtureText } from '../../../../../testing/highlights-fixture';
import { quoteFromSelection } from './quote-from-selection';

const canonical = fixtureText();

describe('quoteFromSelection', () => {
  it('names the paragraph the selection starts in', () => {
    const start = canonical.text.indexOf('link rot');
    const quote = quoteFromSelection({ start, text: 'link rot' }, canonical);
    expect(quote?.text).toBe('link rot');
    expect(quote?.blockNumber).toBeGreaterThanOrEqual(1);
  });

  it('collapses white space and cuts to QuoteMax', () => {
    const text = `a\n b ${'x'.repeat(ARTICLE_ASK_LIMIT.QuoteMax + 50)}`;
    const quote = quoteFromSelection({ start: 0, text }, canonical);
    expect(quote?.text.startsWith('a b ')).toBe(true);
    expect(quote?.text.length).toBeLessThanOrEqual(ARTICLE_ASK_LIMIT.QuoteMax);
  });

  it('answers null for an empty selection or no text', () => {
    expect(quoteFromSelection({ start: 0, text: '   ' }, canonical)).toBeNull();
    expect(quoteFromSelection({ start: 0, text: 'x' }, null)).toBeNull();
  });
});
