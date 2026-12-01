import type { LinkHighlightSummary } from '@shelfmark/contracts';
import type { HighlightLineView } from '../models/highlight-line-view.interface';

/**
 * The highlight line of a link (Reader next, `Cards`): `null` when the link has no highlight or
 * the card field is off, else the first passage, the count and the translated screen reader label.
 */
export function highlightLine(
  summary: LinkHighlightSummary | null | undefined,
  shown: boolean,
  label: (count: number, text: string) => string,
): HighlightLineView | null {
  if (!shown || !summary || summary.count < 1) {
    return null;
  }
  const text = summary.first ?? '';
  return { text, count: summary.count, label: label(summary.count, text) };
}
