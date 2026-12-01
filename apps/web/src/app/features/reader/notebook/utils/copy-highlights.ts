import type { Highlight } from '@shelfmark/contracts';
import type { NotebookSource } from '../models/notebook-source.interface';

/** "title" and the address on a second line; one line when they are the same or one is missing. */
function sourceLines(source: NotebookSource): string[] {
  const title = source.title.trim();
  const url = source.url.trim();
  return [title, url].filter((line, index, all) => line !== '' && all.indexOf(line) === index);
}

/** One passage as a quote: the text in curly quotes and the source line under it. */
export function highlightAsQuote(highlight: Highlight, source: NotebookSource): string {
  const lines = sourceLines(source);
  const credit = lines.length > 0 ? `\n— ${lines.join(', ')}` : '';
  return `“${highlight.text}”${credit}`;
}

/**
 * Every passage as plain text (the Notebook's "Copy all"): the source (title, address) on top,
 * then each passage in curly quotes in the order given, with its note under it behind
 * `noteLabel` ("Note"). Plain text only, nothing is escaped.
 */
export function highlightsAsText(
  highlights: readonly Highlight[],
  source: NotebookSource,
  noteLabel: string,
): string {
  const blocks = highlights.map((highlight) =>
    highlight.note === null
      ? `“${highlight.text}”`
      : `“${highlight.text}”\n${noteLabel}: ${highlight.note}`,
  );
  const head = sourceLines(source).join('\n');
  return [head, ...blocks].filter((part) => part !== '').join('\n\n');
}
