import type { HighlightLinkRef } from './highlight-link-ref.interface';
import type { Highlight } from './highlight.interface';

/** One article with its highlights on the Highlights page ("+N more" for the rest). */
export interface HighlightArticleGroup {
  link: HighlightLinkRef;
  /** All highlights of the link that match the query. */
  count: number;
  /** The first 2 in reading order. */
  items: Highlight[];
}
