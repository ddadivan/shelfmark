import { READER_BLOCK_KIND } from './reader-block-kind.const';
import type { ReaderArticle } from './reader-article.interface';
import type { ReaderBlock } from './reader-block.interface';
import type { ReaderBlockKind } from './reader-block-kind.type';
import type { ReaderListItem } from './reader-list-item.interface';

/** Test helper: a block of `kind` with every other field empty. */
export function block(kind: ReaderBlockKind, fields: Partial<ReaderBlock> = {}): ReaderBlock {
  return {
    kind,
    text: '',
    spans: [],
    items: [],
    ordered: false,
    level: null,
    label: null,
    language: null,
    rows: [],
    header: false,
    imageUrl: null,
    alt: '',
    ...fields,
  };
}

export function paragraph(text: string): ReaderBlock {
  return block(READER_BLOCK_KIND.Paragraph, { text });
}

export function item(text: string, items: ReaderListItem[] = []): ReaderListItem {
  return {
    spans: [{ text, href: null, code: false, emphasis: false, strong: false }],
    items,
  };
}

export function article(blocks: ReaderBlock[]): ReaderArticle {
  return { version: 1, title: 'T', author: null, publishedAt: null, minutes: 1, blocks };
}
