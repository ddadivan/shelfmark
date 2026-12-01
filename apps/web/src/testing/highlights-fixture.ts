import {
  HIGHLIGHT_ORIGIN,
  READER_ARTICLE_VERSION,
  READER_BLOCK_KIND,
  readerArticleText,
  type Highlight,
  type ReaderArticle,
  type ReaderText,
} from '@shelfmark/contracts';
import { readerBlock } from './reader-block';

/** A three-block article (spec helper): heading, paragraph, quote. */
export const FIXTURE_ARTICLE: ReaderArticle = {
  version: READER_ARTICLE_VERSION,
  title: 'Why links break',
  author: null,
  publishedAt: null,
  minutes: 1,
  blocks: [
    readerBlock(READER_BLOCK_KIND.Heading, 'How fast pages disappear'),
    readerBlock(
      READER_BLOCK_KIND.Paragraph,
      'Researchers call this link rot. The direction never varies.',
    ),
    readerBlock(READER_BLOCK_KIND.Quote, 'A saved link is a pointer.'),
  ],
};

/** The canonical text of `FIXTURE_ARTICLE`. */
export function fixtureText(): ReaderText {
  return readerArticleText(FIXTURE_ARTICLE);
}

/** A stored own highlight (spec helper). */
export function highlightOf(patch: Partial<Highlight> = {}): Highlight {
  return {
    id: 'h1',
    linkId: 'link-1',
    text: 'link rot',
    note: null,
    origin: HIGHLIGHT_ORIGIN.Own,
    fromName: null,
    anchored: true,
    startOffset: 0,
    endOffset: 8,
    blockNumber: 2,
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
    ...patch,
  };
}
