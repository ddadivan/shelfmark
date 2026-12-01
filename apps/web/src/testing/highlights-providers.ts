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
import type { HighlightsApi } from '../app/features/reader/highlights/models/highlights-api.interface';
import { NotebookActionsService } from '../app/features/reader/notebook/services/notebook-actions.service';
import { NotebookService } from '../app/features/reader/notebook/services/notebook.service';

/**
 * The page-scoped highlight services of the Link page for component specs (the Reader, the panel
 * and the page now read them): a `HighlightsApi` that has no highlights, the real store and
 * services, and the Notebook's other tabs (Ask: an `ArticleAskApi` that never answers; Digest: a
 * `DigestApi` with no stored Digest). Pass `api` to give the list something, `ask` and `digest`
 * to give the tabs something.
 */
export function provideHighlightsForTest(
  api?: Partial<HighlightsApi>,
  tabs: { ask?: Partial<ArticleAskApi>; digest?: Partial<DigestApi> } = {},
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
  return [
    { provide: HIGHLIGHTS_API, useValue: fake },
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
