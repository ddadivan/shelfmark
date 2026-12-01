import type {
  Highlight,
  HighlightArticleGroup,
  HighlightListItem,
  HighlightSort,
} from '@shelfmark/contracts';

/** What the Highlights page shows: one of two lists (by article, newest first) and how it got there. */
export interface HighlightsPageState {
  sort: HighlightSort;
  /** The search words in force (`''` for none). */
  q: string;
  groups: readonly HighlightArticleGroup[];
  items: readonly HighlightListItem[];
  nextCursor: string | null;
  /** The first page of the current sort and search has answered (or failed). */
  loaded: boolean;
  loadingMore: boolean;
  failed: boolean;
  /** All highlights of an article the person opened with "+N more", by link id. */
  expanded: Readonly<Record<string, readonly Highlight[]>>;
}
