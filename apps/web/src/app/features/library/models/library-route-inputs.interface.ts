import type { Signal } from '@angular/core';
import type { LinksScope } from '../../links/models/links-scope.type';

/** The route-bound inputs of the library page, handed to its page-scoped services as signals. */
export interface LibraryRouteInputs {
  /** From the route data. */
  readonly scope: Signal<LinksScope>;
  /** From the route (`folders/:folderId`). */
  readonly folderId: Signal<string | undefined>;
  /** From the query (`?tag=a&tag=b`): one value or a list; see `parseTagFilter`. */
  readonly tag: Signal<string | readonly string[] | undefined>;
  /** From the query (`?q=signal store`): the search text; see `parseSearchQuery`. */
  readonly q: Signal<unknown>;
  /** From the query (`?sort=oldest`): see `parseFeedSort`. */
  readonly sort: Signal<unknown>;
  /** From the query (`?kind=video`): see `parseLinkKind`. */
  readonly kind: Signal<unknown>;
  /** From the query (`?saved=week`): see `parseSavedWithin`. */
  readonly saved?: Signal<unknown>;
  /** From the query (`?fav=1`): "Only favorites"; see `parseFavoriteParam`. */
  readonly fav?: Signal<unknown>;
  /** From the query (`?hl=1`): "Has highlights"; see `parseHighlightsParam`. */
  readonly hl?: Signal<unknown>;
  /** From the query (`?split=<folder id>`): the right half of the side-by-side view; see `parseSplitParam`. */
  readonly split?: Signal<unknown>;
  /** From the query (`?related=<link id>`): "Show related" (AI-3); read by `SplitRelatedService`. */
  readonly related?: Signal<unknown>;
}
