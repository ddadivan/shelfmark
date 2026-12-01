import { digestAsText } from './digest-as-text';

describe('digestAsText', () => {
  it('writes the heading, the points and the quotes', () => {
    expect(
      digestAsText({
        heading: 'Key points',
        points: ['A', ' ', 'B'],
        quotes: ['Passage'],
        quotesHeading: 'Quotes',
      }),
    ).toBe('Key points\n\n- A\n- B\n\nQuotes\n“Passage”');
  });

  it('is empty without points and quotes', () => {
    expect(digestAsText({ heading: 'H', points: [' '], quotes: [], quotesHeading: 'Q' })).toBe('');
  });
});
