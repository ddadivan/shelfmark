import type { Highlight } from '@shelfmark/contracts';
import type { HighlightRange } from './highlight-range.interface';

/** A highlight and where it can be painted in the current copy; `range` is `null` when orphaned. */
export interface PlacedHighlight {
  highlight: Highlight;
  range: HighlightRange | null;
}
