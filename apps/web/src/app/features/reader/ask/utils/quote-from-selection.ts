import { ARTICLE_ASK_LIMIT, type ArticleAskQuote, type ReaderText } from '@shelfmark/contracts';
import { blockNumberAt } from '../../highlights/utils/block-number-at';

/** What `ui-reader` reports for a selection (`ReaderSelection` without the box). */
interface SelectedText {
  start: number;
  text: string;
}

/**
 * The "About: ..." passage of a selection: white space collapsed (the API refuses control
 * characters), cut to `QuoteMax` characters, with the number of the paragraph it starts in
 * (`¶N`). `null` for an empty selection or when the text has no paragraph at that place.
 */
export function quoteFromSelection(
  selection: SelectedText,
  canonical: ReaderText | null,
): ArticleAskQuote | null {
  const text = selection.text
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, ARTICLE_ASK_LIMIT.QuoteMax)
    .trim();
  const blockNumber = canonical ? blockNumberAt(canonical.segments, selection.start) : null;
  return text === '' || blockNumber === null ? null : { text, blockNumber };
}
