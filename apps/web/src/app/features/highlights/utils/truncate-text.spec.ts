import { truncateText } from './truncate-text';

describe('truncateText', () => {
  it('keeps a short text as it is', () => {
    expect(truncateText('Short one', 20)).toBe('Short one');
    expect(truncateText('exactly ten', 11)).toBe('exactly ten');
  });

  it('cuts a long text at a word end with an ellipsis, within the limit', () => {
    const cut = truncateText('The address still works but the page now says something else', 30);
    expect(cut).toBe('The address still works but…');
    expect(cut.length).toBeLessThanOrEqual(30);
  });

  it('cuts a text without a usable space where it stands', () => {
    expect(truncateText('abcdefghijklmnopqrstuvwxyz', 10)).toBe('abcdefghi…');
  });
});
