import type { Highlight, ReaderText } from '@shelfmark/contracts';

export interface HighlightsState {
  /** The link whose highlights these are; `null` before the first `load`. */
  linkId: string | null;
  /** The canonical text of the stored copy the offsets refer to. */
  canonical: ReaderText | null;
  /** Reading order, orphaned ones last (as the API sends them). */
  items: Highlight[];
  loading: boolean;
  /** The list could not be loaded. */
  failed: boolean;
  /** The highlight in focus (picked in the Notebook or clicked in the text). */
  activeId: string | null;
  /** Counts the times the saved copy turned out to be stale (the Reader reads the article again). */
  staleSerial: number;
}
