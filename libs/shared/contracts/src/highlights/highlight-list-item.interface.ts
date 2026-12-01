import type { HighlightLinkRef } from './highlight-link-ref.interface';
import type { Highlight } from './highlight.interface';

/** A highlight in a list across links (Highlights page, search, Revisit). */
export interface HighlightListItem extends Highlight {
  link: HighlightLinkRef;
}
