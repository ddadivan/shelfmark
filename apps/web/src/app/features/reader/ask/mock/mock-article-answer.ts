import {
  readerArticleText,
  READER_BLOCK_KIND,
  type ArticleAskQuote,
  type ReaderArticle,
} from '@shelfmark/contracts';
import { meaningStems } from '../../../ai/mock/mock-meaning';
import { MOCK_ARTICLE_ASK } from './models/mock-article-ask.const';
import type { MockArticlePart } from './models/mock-article-part.type';

/** A block long enough to say something, with its `¶N` number (`blockIndex + 1`). */
interface Passage {
  readonly number: number;
  readonly text: string;
}

const MIN_PASSAGE = 40;
const TEXT_KINDS: ReadonlySet<string> = new Set([
  READER_BLOCK_KIND.Paragraph,
  READER_BLOCK_KIND.Quote,
  READER_BLOCK_KIND.List,
]);

function passagesOf(article: ReaderArticle): Passage[] {
  const canonical = readerArticleText(article, { hash: false });
  const perBlock = new Map<number, string[]>();
  for (const segment of canonical.segments) {
    const parts = perBlock.get(segment.blockIndex) ?? [];
    parts.push(canonical.text.slice(segment.start, segment.end));
    perBlock.set(segment.blockIndex, parts);
  }
  return [...perBlock.entries()]
    .sort((a, b) => a[0] - b[0])
    .flatMap(([index, parts]): Passage[] => {
      const kind = article.blocks[index]?.kind;
      const text = parts.join('; ').replace(/\s+/gu, ' ').trim();
      return kind !== undefined && TEXT_KINDS.has(kind) && text.length >= MIN_PASSAGE
        ? [{ number: index + 1, text }]
        : [];
    });
}

/** The first sentence of a passage, cut at `SentenceMax` characters. */
function firstSentence(text: string): string {
  const end = text.search(/[.!?](\s|$)/u);
  const sentence = end === -1 ? text : text.slice(0, end + 1);
  return sentence.length > MOCK_ARTICLE_ASK.SentenceMax
    ? `${sentence.slice(0, MOCK_ARTICLE_ASK.SentenceMax - 1).trimEnd()}…`
    : sentence;
}

/**
 * MOCK (Shelf): a deterministic answer to a question about an article, in the shape of the API's:
 * sentences of the paragraphs that share the most words with the question (and the selected
 * passage, which comes first), each followed by its `¶N` citation, numbered like the Reader's
 * blocks. Nothing is invented: the answer only quotes the article. An article with no paragraph
 * long enough gets a line that says so.
 */
export function mockArticleAnswer(
  question: string,
  quote: ArticleAskQuote | null,
  article: ReaderArticle,
): MockArticlePart[] {
  const passages = passagesOf(article);
  if (passages.length === 0) {
    return [{ text: 'The saved text has no passage to answer from.' }];
  }
  const wanted = meaningStems(question);
  const scored = passages
    .map((passage, index) => {
      const stems = meaningStems(passage.text);
      let score = 0;
      for (const stem of wanted) {
        if (stems.has(stem)) {
          score += 1;
        }
      }
      // The selected passage first, then the best matches; earlier paragraphs break ties.
      const rank = quote?.blockNumber === passage.number ? 1000 : score;
      return { passage, rank, index };
    })
    .sort((a, b) => b.rank - a.rank || a.index - b.index)
    .slice(0, MOCK_ARTICLE_ASK.CitedMax)
    .sort((a, b) => a.index - b.index);
  const parts: MockArticlePart[] = [{ text: 'From the saved text: ' }];
  scored.forEach(({ passage }, position) => {
    parts.push(
      {
        text: `${position > 0 ? ' Also, ' : ''}${firstSentence(passage.text).replace(/\.$/u, '')} `,
      },
      { cite: passage.number },
      { text: '.' },
    );
  });
  return parts;
}

/** The answer as the API's `done.turn.answer` writes it: the text with `[¶N]` markers. */
export function mockAnswerText(parts: readonly MockArticlePart[]): string {
  return parts.map((part) => ('text' in part ? part.text : `[¶${part.cite}]`)).join('');
}
