import { HIGHLIGHT_LIMIT } from '../highlights/highlight-limit.const';
import type { HighlightSelector } from '../highlights/highlight-selector.interface';
import { READER_BLOCK_KIND } from './reader-block-kind.const';
import { article, block, paragraph } from './reader-article-fixture.testing';
import {
  buildHighlightSelector,
  highlightBlockNumber,
  highlightContext,
} from './highlight-context';
import { normalizeReaderText } from './normalize-reader-text';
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

  it('keeps the first of two occurrences with equal context and equal distance', () => {
    const text = textOf('abcdefgh');
    // 'x' stands in for a passage found twice at the same distance from the hint.
    const twice = textOf('x1x');
    const selector = {
      text: 'x',
      prefix: '',
      suffix: '',
      startOffset: 1,
      endOffset: 2,
      textHash: text.hash,
    };
    expect(resolveHighlightAnchor(twice, selector)).toEqual({
      anchored: true,
      startOffset: 0,
      endOffset: 1,
    });
  });

  it('falls to the search when the hash matches but the stored range holds other text', () => {
    const text = textOf('Alpha beta gamma.');
    const selector = { ...select(text, 'gamma'), startOffset: 0, endOffset: 5 };
    expect(resolveHighlightAnchor(text, selector)).toEqual({
      anchored: true,
      startOffset: text.text.indexOf('gamma'),
      endOffset: text.text.indexOf('gamma') + 5,
    });
  });

  it('maps a normalised match back across emoji (surrogate pairs)', () => {
    const before = textOf('Fun 😀 “quoted” – ok');
    const selector = select(before, '😀 “quoted” – ok');
    const after = textOf('Fun 😀 "quoted" - ok');
    const result = resolveHighlightAnchor(after, selector);
    expect(result.anchored).toBe(true);
    expect(after.text.slice(result.startOffset, result.endOffset)).toBe('😀 "quoted" - ok');
    const lone = resolveHighlightAnchor(textOf('a 😀  b'), select(textOf('a 😀 b'), '😀 b'));
    expect(lone.anchored).toBe(true);
  });

  it('breaks a tie between normalised matches by the nearest stored offset', () => {
    const before = textOf('one  “same”', 'two  “same”');
    const selector = { ...select(before, '“same”', 1), prefix: '', suffix: '' };
    const after = textOf('one "same"', 'two "same"');
    const result = resolveHighlightAnchor(after, selector);
    expect(result.startOffset).toBe(after.text.lastIndexOf('"same"'));
  });

  it('stays fast on a page of one repeated character', () => {
    const text = textOf('a'.repeat(200_000));
    const selector = {
      text: `${'a'.repeat(40)}b`,
      prefix: '',
      suffix: '',
      startOffset: 10,
      endOffset: 51,
      textHash: 'x'.repeat(64),
    };
    const started = Date.now();
    expect(resolveHighlightAnchor(text, selector).anchored).toBe(false);
    const repeated = resolveHighlightAnchor(text, { ...selector, text: 'a'.repeat(40) });
    expect(repeated.anchored).toBe(true);
    expect(Date.now() - started).toBeLessThan(3000);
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
  it('keeps a suffix that stops at the end of the text', () => {
    const short = textOf('hello world');
    expect(highlightContext(short, 6, 11)).toEqual({ prefix: 'hello ', suffix: '' });
    expect(highlightContext(short, 0, 11)).toEqual({ prefix: '', suffix: '' });
  });

  it('takes exactly ContextChars of prefix when more text precedes', () => {
    const long = textOf('x'.repeat(100));
    const context = highlightContext(long, 40, 50);
    expect(context.prefix).toHaveLength(HIGHLIGHT_LIMIT.ContextChars);
    expect(context.suffix).toHaveLength(HIGHLIGHT_LIMIT.ContextChars);
  });

  it('accepts a passage of exactly TextMax characters and the whole text', () => {
    const long = textOf('y'.repeat(HIGHLIGHT_LIMIT.TextMax + 10));
    const selector = buildHighlightSelector(long, 0, HIGHLIGHT_LIMIT.TextMax);
    expect(selector?.text).toHaveLength(HIGHLIGHT_LIMIT.TextMax);
    expect(selector?.prefix).toBe('');
    const whole = textOf('abc');
    expect(buildHighlightSelector(whole, 0, 3)).toMatchObject({ text: 'abc', suffix: '' });
  });

  it.each([
    [Number.NaN, 3],
    [0, Number.NaN],
    [0, Number.POSITIVE_INFINITY],
    [Number.NEGATIVE_INFINITY, 3],
  ])('refuses the non-finite range %d-%d', (start, end) => {
    expect(buildHighlightSelector(textOf('abcdef'), start, end)).toBeNull();
  });

  it('refuses a range that ends one past the text', () => {
    expect(buildHighlightSelector(textOf('abcdef'), 0, 7)).toBeNull();
  });

  it('returns null for the block number of an empty text', () => {
    expect(highlightBlockNumber(textOf(), 0)).toBeNull();
  });

  it('folds the text through the given function, only when step 3 is reached', () => {
    const text = textOf('Alpha “beta” gamma.', 'Delta epsilon.');
    const selector = { ...select(text, '“beta”'), text: '"beta"', textHash: 'x'.repeat(64) };
    const fold = vi.fn(() => normalizeReaderText(text.text));
    expect(resolveHighlightAnchor(text, selector, fold)).toMatchObject({ anchored: true });
    expect(fold).toHaveBeenCalledTimes(1);

    const exact = { ...select(text, 'Delta'), textHash: 'x'.repeat(64) };
    fold.mockClear();
    expect(resolveHighlightAnchor(text, exact, fold).anchored).toBe(true);
    expect(fold).not.toHaveBeenCalled();
  });
});
