import { fitText } from './fit-text';

describe('fitText', () => {
  it('keeps a text that fits', () => {
    expect(fitText('Short.', 20)).toBe('Short.');
  });

  it('cuts at a late sentence end', () => {
    expect(fitText('First sentence here. Second one that is long.', 30)).toBe(
      'First sentence here.',
    );
  });

  it('cuts at a word with an ellipsis otherwise', () => {
    const cut = fitText('one two three four five six seven', 15);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(15);
  });
});
