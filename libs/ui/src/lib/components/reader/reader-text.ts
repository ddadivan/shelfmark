import { READER_VIEW_BLOCK } from './models/reader-block-kind.const';
import type { ReaderLeafSource } from './models/reader-leaf-source.interface';
import type { ReaderSegment } from './models/reader-segment.interface';
import type { ReaderViewBlock } from './models/reader-view-block.interface';
import type { ReaderViewListItem } from './models/reader-view-list-item.interface';
import type { ReaderViewSpan } from './models/reader-view-span.interface';
import type { ReaderViewText } from './models/reader-view-text.interface';

/** Segments are joined with this character (the canonical text of ADR 0063). */
export const READER_TEXT_SEPARATOR = '\n';

/** Key of a leaf in the reader's lookups: the block and the place inside it. */
export function readerLeafKey(blockIndex: number, path: string): string {
  return `${blockIndex}:${path}`;
}

const plainSpan = (text: string): ReaderViewSpan => ({
  text,
  href: null,
  code: false,
  emphasis: false,
  strong: false,
});

/** The spans of a block; a block without them reads as its plain text (as `ui-reader` draws it). */
export function readerBlockSpans(block: ReaderViewBlock): readonly ReaderViewSpan[] {
  if (block.spans && block.spans.length > 0) {
    return block.spans;
  }
  return block.text === '' ? [] : [plainSpan(block.text)];
}

function listLeaves(
  items: readonly ReaderViewListItem[],
  blockIndex: number,
  prefix: string,
  out: ReaderLeafSource[],
): void {
  items.forEach((item, index) => {
    const path = `${prefix}${index}`;
    out.push({ blockIndex, path, spans: item.spans });
    listLeaves(item.items, blockIndex, `${path}.`, out);
  });
}

/**
 * Every text leaf of the blocks in reading order: a heading, paragraph, quote or note (its text,
 * not its label), each list item (nested items after their parent), each table cell, a code
 * block, an image caption. Pictures, alt text and links' addresses are not text. This follows
 * the canonical text of ADR 0063 (`readerArticleText` in the contracts): a change to what counts
 * as a leaf must change both. TODO(hl-foundation): replace with the contracts function when it lands.
 */
export function readerViewLeaves(blocks: readonly ReaderViewBlock[]): ReaderLeafSource[] {
  const out: ReaderLeafSource[] = [];
  blocks.forEach((block, blockIndex) => {
    switch (block.kind) {
      case READER_VIEW_BLOCK.List:
        listLeaves(block.items ?? [], blockIndex, '', out);
        break;
      case READER_VIEW_BLOCK.Table:
        (block.rows ?? []).forEach((row, r) =>
          row.forEach((cell, c) =>
            out.push({ blockIndex, path: `${r}.${c}`, spans: [plainSpan(cell)] }),
          ),
        );
        break;
      case READER_VIEW_BLOCK.Code:
      case READER_VIEW_BLOCK.Image:
        out.push({ blockIndex, path: '', spans: block.text === '' ? [] : [plainSpan(block.text)] });
        break;
      default:
        out.push({ blockIndex, path: '', spans: readerBlockSpans(block) });
    }
  });
  return out;
}

/** The text of a list of spans. */
export function readerSpansText(spans: readonly ReaderViewSpan[]): string {
  return spans.map((span) => span.text).join('');
}

/**
 * The plain text of the article and its segments: the non-empty leaves joined by `"\n"`. Marks
 * and selections of `ui-reader` are offsets into this text.
 */
export function readerViewText(blocks: readonly ReaderViewBlock[]): ReaderViewText {
  const segments: ReaderSegment[] = [];
  let offset = 0;
  for (const leaf of readerViewLeaves(blocks)) {
    const text = readerSpansText(leaf.spans);
    if (text === '') {
      continue;
    }
    segments.push({
      blockIndex: leaf.blockIndex,
      path: leaf.path,
      start: offset,
      end: offset + text.length,
      text,
    });
    offset += text.length + READER_TEXT_SEPARATOR.length;
  }
  return { text: segments.map((segment) => segment.text).join(READER_TEXT_SEPARATOR), segments };
}
