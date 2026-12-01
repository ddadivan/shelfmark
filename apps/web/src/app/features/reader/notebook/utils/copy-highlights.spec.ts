import { highlightOf } from '../../../../../testing/highlights-fixture';
import { highlightAsQuote, highlightsAsText } from './copy-highlights';

const SOURCE = { title: 'Why links break', url: 'https://slowweb.blog/links' };

describe('copy highlights', () => {
  it('copies one passage as a quote with its source line', () => {
    expect(highlightAsQuote(highlightOf({ text: 'link rot' }), SOURCE)).toBe(
      '“link rot”\n— Why links break, https://slowweb.blog/links',
    );
  });

  it('leaves out the source line when there is none', () => {
    expect(highlightAsQuote(highlightOf({ text: 'link rot' }), { title: '', url: '' })).toBe(
      '“link rot”',
    );
  });

  it('copies all as plain text: the source first, each passage, its note under it', () => {
    const text = highlightsAsText(
      [highlightOf({ text: 'first' }), highlightOf({ text: 'second', note: 'Mine' })],
      SOURCE,
      'Note',
    );
    expect(text).toBe(
      [
        'Why links break',
        'https://slowweb.blog/links',
        '',
        '“first”',
        '',
        '“second”',
        'Note: Mine',
      ].join('\n'),
    );
  });

  it('names the source once when the title is the address', () => {
    expect(
      highlightsAsText(
        [highlightOf({ text: 'x' })],
        { title: 'https://a.test', url: 'https://a.test' },
        'Note',
      ),
    ).toBe('https://a.test\n\n“x”');
  });
});
