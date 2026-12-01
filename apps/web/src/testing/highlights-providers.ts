import type { Provider } from '@angular/core';
import { EMPTY, of } from 'rxjs';
import { ARTICLE_ASK_API } from '../app/features/reader/ask/models/article-ask-api.const';
import type { ArticleAskApi } from '../app/features/reader/ask/models/article-ask-api.interface';
import { ArticleAskActionsService } from '../app/features/reader/ask/services/article-ask-actions.service';
import { ArticleAskStore } from '../app/features/reader/ask/services/article-ask.store';
import { DIGEST_API } from '../app/features/reader/digest/models/digest-api.const';
import type { DigestApi } from '../app/features/reader/digest/models/digest-api.interface';
import { DigestActionsService } from '../app/features/reader/digest/services/digest-actions.service';
import { DigestStore } from '../app/features/reader/digest/services/digest.store';
import { HighlightSelectionService } from '../app/features/reader/highlights/services/highlight-selection.service';
import { HighlightsStore } from '../app/features/reader/highlights/services/highlights.store';
import { HIGHLIGHTS_API } from '../app/features/reader/highlights/models/highlights-api.const';
import { HIGHLIGHTS_LIBRARY_API } from '../app/features/highlights/models/highlights-library-api.const';
import type { HighlightsLibraryApi } from '../app/features/highlights/models/highlights-library-api.interface';
import type { HighlightsApi } from '../app/features/reader/highlights/models/highlights-api.interface';
import { LINK_SHARE_API } from '../app/features/reader/share/models/link-share-api.const';
import type { LinkShareApi } from '../app/features/reader/share/models/link-share-api.interface';
import { LINK_SHARE_OFF } from '../app/features/reader/share/models/link-share-off.const';
import { NotebookActionsService } from '../app/features/reader/notebook/services/notebook-actions.service';
import { NotebookService } from '../app/features/reader/notebook/services/notebook.service';

/**
 * The page-scoped highlight services of the Link page for component specs (the Reader, the panel
 * and the page now read them): a `HighlightsApi` that has no highlights, the real store and
 * services, and the Notebook's other tabs (Ask: an `ArticleAskApi` that never answers; Digest: a
 * `DigestApi` with no stored Digest; Share: a `LinkShareApi` with nothing shared). Pass `api` to
 * give the list something, `ask`, `digest` and `share` to give the tabs something.
 */
export function provideHighlightsForTest(
  api?: Partial<HighlightsApi>,
  tabs: {
    ask?: Partial<ArticleAskApi>;
    digest?: Partial<DigestApi>;
    share?: Partial<LinkShareApi>;
  } = {},
): Provider[] {
  const fake: HighlightsApi = {
    list: () => of({ items: [] }),
    create: () => EMPTY,
    update: () => EMPTY,
    remove: () => of(undefined),
    ...api,
  };
  const askApi: ArticleAskApi = { ask: () => EMPTY, ...tabs.ask };
  const digestApi: DigestApi = {
    get: () => of(null),
    put: () => EMPTY,
    remove: () => of(undefined),
    draft: () => EMPTY,
    ...tabs.digest,
  };
  const shareApi: LinkShareApi = {
    get: () => of(LINK_SHARE_OFF),
    put: () => EMPTY,
    stop: () => of(undefined),
    ...tabs.share,
  };
  return [
    { provide: HIGHLIGHTS_API, useValue: fake },
    { provide: LINK_SHARE_API, useValue: shareApi },
    { provide: ARTICLE_ASK_API, useValue: askApi },
    { provide: DIGEST_API, useValue: digestApi },
    ArticleAskStore,
    ArticleAskActionsService,
    DigestStore,
    DigestActionsService,
    HighlightsStore,
    NotebookService,
    NotebookActionsService,
    HighlightSelectionService,
  ];
}

/**
 * A `HighlightsLibraryApi` with no highlights, for specs of pages that read the counts or the
 * groups across links (the sidebar, Revisit, Search, the Highlights page). Pass `api` to give a
 * call something.
 */
export function provideHighlightsLibraryForTest(api?: Partial<HighlightsLibraryApi>): Provider[] {
  const fake: HighlightsLibraryApi = {
    list: () => of({ items: [], nextCursor: null }),
    articles: () => of({ groups: [], nextCursor: null, total: 0, articles: 0 }),
    summary: () => of({ highlights: 0, articles: 0 }),
    revisit: () => of({ items: [] }),
    ...api,
  };
  return [{ provide: HIGHLIGHTS_LIBRARY_API, useValue: fake }];
}
