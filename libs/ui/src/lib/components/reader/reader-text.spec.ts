import { describe, expect, it } from 'vitest';
import { READER_VIEW_BLOCK } from './models/reader-block-kind.const';
import type { ReaderViewBlock } from './models/reader-view-block.interface';
import type { ReaderViewSpan } from './models/reader-view-span.interface';
import { markSpans, normalizeMarks } from './reader-marks';
import { readerBlockSpans, readerLeafKey, readerViewLeaves, readerViewText } from './reader-text';

const span = (text: string, extra: Partial<ReaderViewSpan> = {}): ReaderViewSpan => ({
  text,
  href: null,
  code: false,
  emphasis: false,
  strong: false,
  ...extra,
});
const block = (kind: ReaderViewBlock['kind'], text: string, extra: Partial<ReaderViewBlock> = {}) =>
  ({ kind, text, ...extra }) as ReaderViewBlock;

const BLOCKS: readonly ReaderViewBlock[] = [
  block(READER_VIEW_BLOCK.Heading, 'Title', { level: 2 }),
  block(READER_VIEW_BLOCK.Paragraph, 'ab', { spans: [span('a'), span('b', { strong: true })] }),
  block(READER_VIEW_BLOCK.List, '', {
    items: [
      { spans: [span('one')], items: [{ spans: [span('nested')], items: [] }] },
      { spans: [span('two')], items: [] },
    ],
  }),
  block(READER_VIEW_BLOCK.Note, 'careful', { label: 'Warning' }),
  block(READER_VIEW_BLOCK.Code, 'x = 1'),
  block(READER_VIEW_BLOCK.Table, '', {
    rows: [
      ['h1', 'h2'],
      ['c1', ''],
    ],
  }),
  block(READER_VIEW_BLOCK.Image, '', { alt: 'a picture', imageUrl: 'https://x.test/a.png' }),
  block(READER_VIEW_BLOCK.Image, 'A caption', { alt: 'ignored' }),
  block(READER_VIEW_BLOCK.Paragraph, ''),
];

describe('readerViewText', () => {
  it('joins the text leaves in reading order by newlines', () => {
    expect(readerViewText(BLOCKS).text).toBe(
      [
        'Title',
        'ab',
        'one',
        'nested',
        'two',
        'careful',
        'x = 1',
        'h1',
        'h2',
        'c1',
        'A caption',
      ].join('\n'),
    );
  });

  it('leaves out labels, alt text, urls and empty leaves', () => {
    const { text } = readerViewText(BLOCKS);
    for (const left of ['Warning', 'a picture', 'ignored', 'https']) {
      expect(text).not.toContain(left);
    }
  });

  it('gives every segment its block, path and offsets into the text', () => {
    const { text, segments } = readerViewText(BLOCKS);
    for (const segment of segments) {
      expect(text.slice(segment.start, segment.end)).toBe(segment.text);
    }
    expect(segments.map((s) => `${s.blockIndex}:${s.path}`)).toEqual([
      '0:',
      '1:',
      '2:0',
      '2:0.0',
      '2:1',
      '3:',
      '4:',
      '5:0.0',
      '5:0.1',
      '5:1.0',
      '7:',
    ]);
  });

  it('is empty without blocks', () => {
    expect(readerViewText([])).toEqual({ text: '', segments: [] });
  });

  it('builds the lookup key of a leaf and the leaves with empty ones included', () => {
    expect(readerLeafKey(2, '0.1')).toBe('2:0.1');
    expect(readerViewLeaves(BLOCKS).some((leaf) => leaf.blockIndex === 8)).toBe(true);
  });

  it('reads a block without spans as its plain text', () => {
    expect(readerBlockSpans(block(READER_VIEW_BLOCK.Paragraph, 'hi')).map((s) => s.text)).toEqual([
      'hi',
    ]);
    expect(readerBlockSpans(block(READER_VIEW_BLOCK.Paragraph, ''))).toEqual([]);
  });
});

describe('normalizeMarks', () => {
  it('sorts, drops empty and invalid ranges and clips overlaps', () => {
    expect(
      normalizeMarks([
        { id: 'b', start: 8, end: 12 },
        { id: 'a', start: 2, end: 10 },
        { id: 'empty', start: 5, end: 5 },
        { id: 'neg', start: -1, end: 3 },
        { id: 'nan', start: Number.NaN, end: 3 },
        { id: 'inside', start: 3, end: 6 },
      ]).map((m) => [m.id, m.start, m.end]),
    ).toEqual([
      ['a', 2, 10],
      ['b', 10, 12],
    ]);
  });
});

describe('markSpans', () => {
  const spans = [span('Hello '), span('brave', { strong: true }), span(' world')];

  it('returns the spans as they are when no mark touches the leaf', () => {
    expect(markSpans(spans, 100, [{ id: 'm', start: 0, end: 50 }])).toBe(spans);
  });

  it('cuts at the borders and keeps the style of every piece', () => {
    const out = markSpans(spans, 10, [{ id: 'm', start: 13, end: 19, note: true }]);
    expect(out.map((s) => [s.text, s.strong, s.mark?.id ?? null])).toEqual([
      ['Hel', false, null],
      ['lo ', false, 'm'],
      ['bra', true, 'm'],
      ['ve', true, null],
      [' world', false, null],
    ]);
    expect(out[1].mark).toEqual({ id: 'm', note: true, active: false });
    expect(out.map((s) => s.text).join('')).toBe('Hello brave world');
  });

  it('marks the part of a mark that crosses into the leaf and several marks in one leaf', () => {
    const out = markSpans([span('abcdef')], 10, [
      { id: 'a', start: 5, end: 12, active: true },
      { id: 'b', start: 14, end: 30 },
    ]);
    expect(out.map((s) => [s.text, s.mark?.id ?? null])).toEqual([
      ['ab', 'a'],
      ['cd', null],
      ['ef', 'b'],
    ]);
    expect(out[0].mark?.active).toBe(true);
  });
});
