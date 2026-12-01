import type { LinkKind } from '../links/link-kind.type';
import type { LinkSortField } from '../links/link-sort-field.type';
import type { SavedWithin } from '../links/saved-within.type';
import type { SortOrder } from '../pagination/sort-order.type';
import type { SavedViewScope } from './saved-view-scope.type';

/** The stored filter of a saved view, always complete and normalized in responses. */
export interface SavedViewQuery {
  scope: SavedViewScope;
  /** Set exactly when `scope` is `folder`. */
  folderId: string | null;
  /** Normalized tag names (AND), at most `SAVED_VIEW_LIMIT.TagsMax`; `[]` = no tag filter. */
  tags: string[];
  /** `null` = every kind. */
  kind: LinkKind | null;
  sort: LinkSortField;
  order: SortOrder;
  /** Search text, `''` = no search. */
  q: string;
  /** Saved in the last week or month, counted back from each request (`SAVED_WITHIN`); `null` = any time. */
  saved: SavedWithin | null;
  /** Only favorites (on top of the scope); `false` = favorites or not. */
  favorite: boolean;
  /** Only links with a highlight; `false` = with or without (read as `false` for views stored before highlights). */
  hasHighlights: boolean;
}
