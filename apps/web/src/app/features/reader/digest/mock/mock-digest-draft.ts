import {
  DIGEST_KIND,
  readerArticleText,
  READER_BLOCK_KIND,
  type DigestKind,
  type ReaderArticle,
} from '@shelfmark/contracts';
import { MOCK_DIGEST } from './models/mock-digest.const';

const MIN_PASSAGE = 40;

/** The first sentence of a text, cut at `PointChars` characters. */
function sentence(text: string): string {
  const end = text.search(/[.!?](\s|$)/u);
  const first = end === -1 ? text : text.slice(0, end + 1);
  return first.length > MOCK_DIGEST.PointChars
    ? `${first.slice(0, MOCK_DIGEST.PointChars - 1).trimEnd()}…`
    : first;
}

/** What each kind of draft puts in front of a sentence of the article. */
const LEAD: Readonly<Record<DigestKind, string>> = {
  [DIGEST_KIND.KeyPoints]: '',
  [DIGEST_KIND.Summary]: 'In short: ',
  [DIGEST_KIND.ActionSteps]: 'Try this: ',
  [DIGEST_KIND.Terms]: 'Term: ',
  [DIGEST_KIND.Questions]: 'Ask yourself: ',
  [DIGEST_KIND.Goal]: '',
};

/**
 * MOCK (Shelf): a deterministic draft in the shape of the API's `parseDigestOutput`: the first
 * sentences of the article's first long paragraphs, worded by kind; with the `goal` kind the
 * first point says what the reader wanted. Nothing is invented beyond that.
 */
export function mockDigestPoints(kind: DigestKind, goal: string, article: ReaderArticle): string[] {
  const canonical = readerArticleText(article, { hash: false });
  const perBlock = new Map<number, string[]>();
  for (const segment of canonical.segments) {
    const parts = perBlock.get(segment.blockIndex) ?? [];
    parts.push(canonical.text.slice(segment.start, segment.end));
    perBlock.set(segment.blockIndex, parts);
  }
  const lead = LEAD[kind];
  const points = [...perBlock.entries()]
    .sort((a, b) => a[0] - b[0])
    .flatMap(([index, parts]): string[] => {
      const text = parts.join('; ').replace(/\s+/gu, ' ').trim();
      return article.blocks[index]?.kind === READER_BLOCK_KIND.Paragraph &&
        text.length >= MIN_PASSAGE
        ? [`${lead}${sentence(text)}`]
        : [];
    })
    .slice(0, MOCK_DIGEST.Points);
  return kind === DIGEST_KIND.Goal
    ? [`For your goal, ${goal}: start with the points below.`, ...points]
    : points;
}
