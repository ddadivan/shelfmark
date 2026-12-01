import type { HighlightOrigin } from './highlight-origin.type';

/** A highlight of the session user (never anyone else's). Offsets index `readerArticleText`. */
export interface Highlight {
  id: string;
  linkId: string;
  /** The passage as saved; shown everywhere, also when the highlight is orphaned. */
  text: string;
  /** Plain text, at most `HIGHLIGHT_LIMIT.NoteMax`; `null` when none. */
  note: string | null;
  origin: HighlightOrigin;
  /** The sender's first name for a received highlight; `null` when hidden or not received. */
  fromName: string | null;
  /** `false`: not in the current copy ("Not in the current copy" group, no mark in the text). */
  anchored: boolean;
  startOffset: number;
  endOffset: number;
  /** `blockIndex + 1` of the start segment ("Paragraph 5"); `null` when orphaned. */
  blockNumber: number | null;
  createdAt: string;
  updatedAt: string;
}
