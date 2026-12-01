/**
 * One highlight drawn in `ui-reader`: a range of the article's plain text (`start` inclusive,
 * `end` exclusive) as offsets into the text `readerViewText()` builds (the text segments of the
 * blocks in reading order joined by `"\n"`; this is the text the contracts function
 * `readerArticleText` defines, so the stored highlight offsets apply as they are).
 */
export interface ReaderMark {
  /** Identifies the mark in `markActivated` and in `data-mark-id`. */
  readonly id: string;
  readonly start: number;
  readonly end: number;
  /** The highlight has a note: a dotted underline under the sage. */
  readonly note?: boolean;
  /** The highlight is the one in focus (picked in the Notebook): a solid underline. */
  readonly active?: boolean;
}
