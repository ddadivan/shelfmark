import { highlightWords, matchesWords } from './highlight-words';

describe('highlight words', () => {
  it('splits on white space and drops blanks', () => {
    expect(highlightWords('  link   rot ')).toEqual(['link', 'rot']);
    expect(highlightWords('')).toEqual([]);
  });

  it('needs every word in the passage or the note, in any case', () => {
    expect(matchesWords('Link rot is real', null, ['LINK', 'rot'])).toBe(true);
    expect(matchesWords('Link rot', 'my figma tutorials', ['figma'])).toBe(true);
    expect(matchesWords('Link rot', null, ['figma'])).toBe(false);
    expect(matchesWords('anything', null, [])).toBe(true);
  });
});
