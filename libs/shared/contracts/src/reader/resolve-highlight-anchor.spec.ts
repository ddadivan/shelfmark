import { HIGHLIGHT_LIMIT } from '../highlights/highlight-limit.const';
import type { HighlightSelector } from '../highlights/highlight-selector.interface';
import { READER_BLOCK_KIND } from './reader-block-kind.const';
import { article, block, paragraph } from './reader-article-fixture.testing';
import {
  buildHighlightSelector,
  highlightBlockNumber,
  highlightContext,
} from './highlight-context';
import { readerArticleText } from './reader-article-text';
import { resolveHighlightAnchor } from './resolve-highlight-anchor';

function textOf(...paragraphs: string[]) {
  return readerArticleText(article(paragraphs.map(paragraph)));
}

function select(text: ReturnType<typeof textOf>, passage: string, nth = 0): HighlightSelector {
  let from = -1;
  for (let i = 0; i <= nth; i += 1) from = text.text.indexOf(passage, from + 1);
  const selector = buildHighlightSelector(text, from, from + passage.length);
  if (selector === null) throw new Error('bad selection');
  return selector;
}

describe('resolveHighlightAnchor', () => {
  it('keeps the stored range when the copy is unchanged', () => {
    const text = textOf('Alpha beta gamma.', 'Delta epsilon.');
    const selector = select(text, 'beta gamma');
    expect(resolveHighlightAnchor(text, selector)).toEqual({
      anchored: true,
      startOffset: selector.startOffset,
      endOffset: selector.endOffset,
    });
  });

  it('finds a passage that moved when text was added before it', () => {
    const before = textOf('Alpha beta gamma.');
    const selector = select(before, 'beta gamma');
    const after = textOf('A new first paragraph.', 'Alpha beta gamma.');
    const result = resolveHighlightAnchor(after, selector);
    expect(result.anchored).toBe(true);
    expect(after.text.slice(result.startOffset, result.endOffset)).toBe('beta gamma');
    expect(result.startOffset).not.toBe(selector.startOffset);
  });

  it('picks the occurrence with the matching context among duplicates', () => {
    const before = textOf('Red is the colour of apples.', 'Red is the colour of roses and love.');
    const selector = select(before, 'Red is the colour', 1);
    const after = textOf(
      'Red is the colour of apples.',
      'Intro.',
      'Red is the colour of roses and love.',
    );
    const result = resolveHighlightAnchor(after, selector);
    expect(after.text.slice(result.endOffset)).toMatch(/^ of roses/);
  });

  it('breaks a context tie by the nearest stored offset', () => {
    const before = textOf('same words', 'same words');
    const selector = select(before, 'same words', 1);
    const after = textOf('same words', 'same words', 'extra');
    const result = resolveHighlightAnchor(after, { ...selector, prefix: '', suffix: '' });
    expect(result.startOffset).toBe(selector.startOffset);
  });

  it('matches through folded whitespace, quotes and dashes and maps back to original offsets', () => {
    const before = textOf('He said “yes” – twice.');
    const selector = select(before, 'said “yes” – twice');
    const after = textOf('He  said "yes" - twice.');
    const result = resolveHighlightAnchor(after, selector);
    expect(result.anchored).toBe(true);
    expect(after.text.slice(result.startOffset, result.endOffset)).toBe('said "yes" - twice');
  });

  it('matches a decomposed accent against its composed form', () => {
    const selector = select(textOf('Café au lait'), 'Café');
    const after = textOf('Café au lait');
    const result = resolveHighlightAnchor(after, selector);
    expect(result.anchored).toBe(true);
    expect(after.text.slice(result.startOffset, result.endOffset)).toBe('Café');
  });

  it('is orphaned, with the stored offsets echoed, when the passage is gone', () => {
    const selector = select(textOf('Alpha beta gamma.'), 'beta gamma');
    const result = resolveHighlightAnchor(textOf('Alpha changed entirely.'), selector);
    expect(result).toEqual({
      anchored: false,
      startOffset: selector.startOffset,
      endOffset: selector.endOffset,
    });
  });

  it('does not fuzzy-match a changed word', () => {
    const selector = select(textOf('The price is 10 dollars.'), 'price is 10 dollars');
    expect(resolveHighlightAnchor(textOf('The price is 12 dollars.'), selector).anchored).toBe(
      false,
    );
  });

  it('anchors a passage that spans blocks (the newline is part of the text)', () => {
    const before = textOf('End of one.', 'Start of two.');
    const selector = select(before, 'one.\nStart');
    expect(resolveHighlightAnchor(before, selector).anchored).toBe(true);
    const after = textOf('Prelude.', 'End of one.', 'Start of two.');
    const result = resolveHighlightAnchor(after, selector);
    expect(after.text.slice(result.startOffset, result.endOffset)).toBe('one.\nStart');
    // The blocks were merged into one line: the folded search still finds it.
    expect(resolveHighlightAnchor(textOf('End of one. Start of two.'), selector).anchored).toBe(
      true,
    );
  });

  it('survives an out-of-range stored offset', () => {
    const text = textOf('Short.');
    const selector = { ...select(text, 'Short'), startOffset: 500, endOffset: 505 };
    expect(resolveHighlightAnchor(text, selector)).toMatchObject({
      anchored: true,
      startOffset: 0,
    });
  });
});

describe('highlightContext, buildHighlightSelector and highlightBlockNumber', () => {
  const text = textOf('a'.repeat(50), 'passage here', 'b'.repeat(50));

  it('takes at most ContextChars on each side, across blocks', () => {
    const start = text.text.indexOf('passage');
    const context = highlightContext(text, start, start + 7);
    expect(context.prefix).toBe(`${'a'.repeat(HIGHLIGHT_LIMIT.ContextChars - 1)}\n`);
    expect(context.suffix.length).toBe(HIGHLIGHT_LIMIT.ContextChars);
    expect(highlightContext(text, 0, 3).prefix).toBe('');
  });

  it('builds a selector from the canonical text only', () => {
    const selector = buildHighlightSelector(text, 51, 58);
    expect(selector).toMatchObject({
      text: 'passage',
      startOffset: 51,
      endOffset: 58,
      textHash: text.hash,
    });
  });

  it.each([
    [1.5, 4],
    [-1, 4],
    [4, 4],
    [5, 4],
    [0, 99999],
    [0, HIGHLIGHT_LIMIT.TextMax + 1],
  ])('refuses the range %d-%d', (start, end) => {
    expect(buildHighlightSelector(textOf('x'.repeat(5000)), start, end)).toBeNull();
    expect(buildHighlightSelector(textOf('abcdef'), start, end)).toBeNull();
  });

  it('refuses a whitespace-only passage', () => {
    expect(buildHighlightSelector(textOf('a   b'), 1, 4)).toBeNull();
  });

  it('numbers paragraphs from the block of the start offset', () => {
    expect(highlightBlockNumber(text, 0)).toBe(1);
    expect(highlightBlockNumber(text, 50)).toBe(2);
    expect(highlightBlockNumber(text, 51)).toBe(2);
    expect(highlightBlockNumber(text, text.text.length - 1)).toBe(3);
    expect(highlightBlockNumber(text, text.text.length)).toBeNull();
    expect(highlightBlockNumber(text, -1)).toBeNull();
  });

  it('counts a list item or table cell in its top-level block', () => {
    const mixed = readerArticleText(
      article([paragraph('p'), block(READER_BLOCK_KIND.Table, { rows: [['a', 'b']] })]),
    );
    expect(highlightBlockNumber(mixed, mixed.text.indexOf('b'))).toBe(2);
  });
});
