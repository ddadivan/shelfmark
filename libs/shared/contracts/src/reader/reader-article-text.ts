import { READER_BLOCK_KIND } from './reader-block-kind.const';
import type { ReaderArticle } from './reader-article.interface';
import type { ReaderListItem } from './reader-list-item.interface';
import { READER_TEXT_SEPARATOR } from './reader-text-separator.const';
import type { ReaderText } from './reader-text.interface';
import type { ReaderTextSegment } from './reader-text-segment.interface';
import { sha256Hex } from './sha256-hex';

interface Leaf {
  blockIndex: number;
  path: number[];
  text: string;
}

function itemText(item: ReaderListItem): string {
  return item.spans.map((span) => span.text).join('');
}

function listLeaves(
  blockIndex: number,
  items: ReaderListItem[],
  parent: number[],
  out: Leaf[],
): void {
  items.forEach((item, index) => {
    const path = [...parent, index];
    out.push({ blockIndex, path, text: itemText(item) });
    listLeaves(blockIndex, item.items, path, out);
  });
}

/**
 * The canonical text of an article (ADR 0063 section 1): one segment per text leaf in reading
 * order (heading, paragraph, quote, note, code, image caption, each list item with nested items
 * after their parent, each table cell), empty leaves skipped, joined with `"\n"`. Never includes
 * URLs, `imageUrl`, `alt` or a note's label. Pure and deterministic: the server stores offsets into
 * this text and the web maps a selection onto it. Changing which leaves count changes every offset,
 * so it goes with a `READER_ARTICLE_VERSION` bump. `options.hash: false` leaves the hash out
 * (`''`) when only the text and segments are used (block numbers of a list).
 */
export function readerArticleText(
  article: ReaderArticle,
  options: { hash?: boolean } = {},
): ReaderText {
  const leaves: Leaf[] = [];
  article.blocks.forEach((block, blockIndex) => {
    switch (block.kind) {
      case READER_BLOCK_KIND.List:
        listLeaves(blockIndex, block.items, [], leaves);
        break;
      case READER_BLOCK_KIND.Table:
        block.rows.forEach((row, rowIndex) =>
          row.forEach((cell, cellIndex) =>
            leaves.push({ blockIndex, path: [rowIndex, cellIndex], text: cell }),
          ),
        );
        break;
      default:
        leaves.push({ blockIndex, path: [], text: block.text });
    }
  });

  const segments: ReaderTextSegment[] = [];
  const parts: string[] = [];
  let length = 0;
  for (const leaf of leaves) {
    if (leaf.text === '') continue;
    if (parts.length > 0) length += READER_TEXT_SEPARATOR.length;
    segments.push({
      blockIndex: leaf.blockIndex,
      start: length,
      end: length + leaf.text.length,
      path: leaf.path,
    });
    parts.push(leaf.text);
    length += leaf.text.length;
  }
  const text = parts.join(READER_TEXT_SEPARATOR);
  // `hash: false` skips the SHA-256 (`hash` is then `''`) for callers that only need the segments.
  return { text, segments, hash: options.hash === false ? '' : sha256Hex(text) };
}
