import type { ReaderSelectionRect } from './reader-selection-rect.interface';

/**
 * What `ui-reader` reports when the person has selected article text: `start` / `end` are
 * offsets into the plain text of `readerViewText()` (see `ReaderMark`), trimmed of leading and
 * trailing whitespace; `text` is that slice; `rect` is the selection's box for the toolbar.
 * TODO(hl-foundation): the feature checks `text` against `readerArticleText(article)` from
 * `@shelfmark/contracts` once that exists; the offsets are meant to be the same.
 */
export interface ReaderSelection {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly rect: ReaderSelectionRect;
}
