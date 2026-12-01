import { resolveHighlightAnchor, type Highlight, type ReaderText } from '@shelfmark/contracts';
import type { PlacedHighlight } from '../models/placed-highlight.interface';

/**
 * Where each highlight is painted in the copy on screen. The API's stored offsets are trusted once
 * `slice === text` holds (ADR 0063: the read path never re-anchors); on a mismatch (the mock, a
 * copy that changed meanwhile) the exact passage is looked for with the resolver, for display
 * only, and a highlight that is `anchored: false` or found nowhere has no range (orphaned).
 */
export function placeHighlights(
  items: readonly Highlight[],
  canonical: ReaderText | null,
): PlacedHighlight[] {
  return items.map((highlight) => {
    if (!canonical || !highlight.anchored) {
      return { highlight, range: null };
    }
    const { startOffset, endOffset, text } = highlight;
    if (canonical.text.slice(startOffset, endOffset) === text) {
      return { highlight, range: { start: startOffset, end: endOffset } };
    }
    const found = resolveHighlightAnchor(canonical, {
      text,
      prefix: '',
      suffix: '',
      startOffset,
      endOffset,
      textHash: '',
    });
    return {
      highlight,
      range: found.anchored ? { start: found.startOffset, end: found.endOffset } : null,
    };
  });
}
