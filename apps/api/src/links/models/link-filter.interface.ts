import type { LinkKind, SavedWithin } from '@shelfmark/contracts';

/** The filters shared by the list endpoint (and, later, the export): what narrows a user's links. */
export interface LinkFilter {
  /** Direct children of this folder. */
  folderId?: string;
  /** Only links without a folder. */
  unsorted?: boolean;
  favorite?: boolean;
  /** Normalized tag names; a link must have all of them. */
  tag?: readonly string[];
  /** Free text; split into words, every word must match the title, note or URL (`buildLinkWhere` can leave the note out). */
  q?: string;
  /** Only links of this kind (ADR 0038). */
  kind?: LinkKind;
  /** Only links saved in the last 7 or 30 days (`SAVED_WITHIN_DAYS`), counted back from `options.now`. */
  saved?: SavedWithin;
  /** Only links with at least one highlight of the user's. */
  hasHighlights?: boolean;
}
