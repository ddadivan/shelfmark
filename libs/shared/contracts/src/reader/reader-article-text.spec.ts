import { READER_BLOCK_KIND } from './reader-block-kind.const';
import { article, block, item, paragraph } from './reader-article-fixture.testing';
import { readerArticleText } from './reader-article-text';
import { sha256Hex } from './sha256-hex';

describe('readerArticleText', () => {
  it('joins the text leaves in reading order with a newline', () => {
    const text = readerArticleText(
      article([
        block(READER_BLOCK_KIND.Heading, { text: 'Title', level: 2 }),
        paragraph('First.'),
        block(READER_BLOCK_KIND.Code, { text: 'a = 1', language: 'ts' }),
      ]),
    );
    expect(text.text).toBe('Title\nFirst.\na = 1');
    expect(text.segments).toEqual([
      { blockIndex: 0, start: 0, end: 5, path: [] },
      { blockIndex: 1, start: 6, end: 12, path: [] },
      { blockIndex: 2, start: 13, end: 18, path: [] },
    ]);
    expect(text.hash).toBe(sha256Hex(text.text));
  });

  it('puts nested list items after their parent and keeps their path', () => {
    const text = readerArticleText(
      article([
        paragraph('x'),
        block(READER_BLOCK_KIND.List, {
          items: [item('one', [item('one-a'), item('one-b')]), item('two')],
        }),
      ]),
    );
    expect(text.text).toBe('x\none\none-a\none-b\ntwo');
    expect(text.segments.slice(1).map((segment) => segment.path)).toEqual([
      [0],
      [0, 0],
      [0, 1],
      [1],
    ]);
    expect(
      text.segments.every((segment) => segment.blockIndex === 0 || segment.blockIndex === 1),
    ).toBe(true);
  });

  it('reads a table cell by cell and skips empty leaves, urls, alt text and labels', () => {
    const text = readerArticleText(
      article([
        block(READER_BLOCK_KIND.Table, {
          rows: [
            ['a', ''],
            ['b', 'c'],
          ],
        }),
        block(READER_BLOCK_KIND.Image, {
          text: 'Caption',
          imageUrl: 'https://x.test/i.png',
          alt: 'Alt',
        }),
        block(READER_BLOCK_KIND.Note, { label: 'Tip', text: 'Body' }),
        paragraph(''),
      ]),
    );
    expect(text.text).toBe('a\nb\nc\nCaption\nBody');
    expect(text.segments.slice(0, 3).map((segment) => segment.path)).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
  });

  it('is empty and stable for an article without text', () => {
    const text = readerArticleText(article([]));
    expect(text).toEqual({ text: '', segments: [], hash: sha256Hex('') });
    expect(readerArticleText(article([paragraph('same')])).hash).toBe(
      readerArticleText(article([paragraph('same')])).hash,
    );
  });

  it('leaves the hash out on request and keeps text and segments the same', () => {
    const doc = article([paragraph('One.'), paragraph('Two.')]);
    const full = readerArticleText(doc);
    const light = readerArticleText(doc, { hash: false });
    expect(light.hash).toBe('');
    expect(light.text).toBe(full.text);
    expect(light.segments).toEqual(full.segments);
  });
});
