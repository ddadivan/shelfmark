import { readFileSync } from 'node:fs';
import {
  readerArticleText,
  resolveHighlightAnchor,
  buildHighlightSelector,
} from '@shelfmark/contracts';
import { extractReaderArticle } from './extract-reader-article';

const NOW = Date.parse('2026-11-25T12:00:00Z');

/**
 * The canonical text (ADR 0063 section 1) of every real-page fixture, pinned. Stored highlight
 * offsets point into this text, so a change to the extractor or to `readerArticleText` that moves
 * a character fails here: bump `READER_ARTICLE_VERSION` (which re-anchors highlights) and re-pin.
 */
interface Pin {
  file: string;
  url: string;
  length: number;
  segments: number;
  hash: string;
}

const PINS: Pin[] = [
  {
    file: 'angular',
    url: 'https://angular.dev/guide/signals/resource',
    length: 11678,
    segments: 104,
    hash: 'fd7d4b3cdb5d7d8a3d9b17ae56fafd924f677ba602315e1e3ba256b63459ae57',
  },
  {
    file: 'mdn',
    url: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch',
    length: 22181,
    segments: 131,
    hash: '2f6e5954ac072814c73bbd8e20502b6b2af42cfdaf4ed1e2d59a008396bfc7c2',
  },
  {
    file: 'webdev',
    url: 'https://web.dev/articles/lcp',
    length: 14653,
    segments: 86,
    hash: '2848b7b5965eb8d1359a42876ba2fa9c47c8eca3e3f7b9132c37a4f4feb07776',
  },
  {
    file: 'medium-synthetic',
    url: 'https://medium.com/@sample/why-i-stopped-using-a-to-do-app-abc123',
    length: 1300,
    segments: 13,
    hash: 'e9e125e7f4ae2a40d7af9809e400f9e27ce0973cc49d14f07dfda747d2899af6',
  },
  {
    file: 'github-synthetic',
    url: 'https://github.com/sample-org/sample-lib',
    length: 766,
    segments: 18,
    hash: '47fa07ff99f71a82521c7a162082f07f38b789c08141dfcc81f4088fa67b7c54',
  },
  {
    file: 'wikibooks',
    url: 'https://en.wikibooks.org/wiki/Cookbook:Pancakes_(North_American)',
    length: 2022,
    segments: 28,
    hash: 'd61eb0604baa6d5834fc1a7bfd63a957ea5ad88f96a95a6607889b650913aeeb',
  },
  {
    file: 'wikipedia',
    url: 'https://en.wikipedia.org/wiki/Trench_coat',
    length: 5571,
    segments: 20,
    hash: '51f2507c9220092e18642dbf7f6b5229fc0f387fa21cdca5608507ce57c171b0',
  },
  {
    file: 'allbirds',
    url: 'https://www.allbirds.com/products/womens-tree-breezer-warm-camel-dark',
    length: 2849,
    segments: 64,
    hash: '387c9b644beae3014fc2184946f610d330d63784e4cb65d8e012cd63f7ffd731',
  },
  {
    file: 'taylorstitch',
    url: 'https://www.taylorstitch.com/products/sunset-cardigan-in-rust-terry-2611',
    length: 1309,
    segments: 16,
    hash: 'e9bceb46f23ff9013e386944254d4b7cccab1911cf720d24ea66077558a6b25e',
  },
];

describe.each(PINS)('canonical text of the real page $file', (page) => {
  const html = readFileSync(new URL(`../fixtures/real/${page.file}.html`, import.meta.url), 'utf8');
  const article = extractReaderArticle(html, 'Fallback title', page.url, NOW);
  if (article === null) throw new Error(`no article for ${page.file}`);
  const text = readerArticleText(article);

  it('is pinned: length, number of leaves and hash', () => {
    expect({ length: text.text.length, segments: text.segments.length, hash: text.hash }).toEqual({
      length: page.length,
      segments: page.segments,
      hash: page.hash,
    });
  });

  it('has contiguous leaves joined by a single newline (code leaves may hold blank lines of their own)', () => {
    expect(text.segments[0]?.start).toBe(0);
    text.segments.forEach((segment, index) => {
      expect(segment.end).toBeGreaterThan(segment.start);
      const next = text.segments[index + 1];
      if (next !== undefined) expect(next.start).toBe(segment.end + 1);
      else expect(segment.end).toBe(text.text.length);
    });
  });

  it('anchors a passage of the middle leaf as stored, and again after the copy is read twice', () => {
    const middle = text.segments[Math.floor(text.segments.length / 2)];
    if (middle === undefined) throw new Error('no leaf');
    const end = Math.min(middle.end, middle.start + 40);
    const selector = buildHighlightSelector(text, middle.start, end);
    if (selector === null) return;
    const again = readerArticleText(article);
    expect(again).toEqual(text);
    expect(resolveHighlightAnchor(again, selector)).toEqual({
      anchored: true,
      startOffset: middle.start,
      endOffset: end,
    });
  });
});
