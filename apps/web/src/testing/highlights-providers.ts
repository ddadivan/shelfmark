import type { Provider } from '@angular/core';
import { EMPTY, of } from 'rxjs';
import { HighlightSelectionService } from '../app/features/reader/highlights/services/highlight-selection.service';
import { HighlightsStore } from '../app/features/reader/highlights/services/highlights.store';
import { HIGHLIGHTS_API } from '../app/features/reader/highlights/models/highlights-api.const';
import { HIGHLIGHTS_LIBRARY_API } from '../app/features/highlights/models/highlights-library-api.const';
import type { HighlightsLibraryApi } from '../app/features/highlights/models/highlights-library-api.interface';
import type { HighlightsApi } from '../app/features/reader/highlights/models/highlights-api.interface';
import { NotebookActionsService } from '../app/features/reader/notebook/services/notebook-actions.service';
import { NotebookService } from '../app/features/reader/notebook/services/notebook.service';

/**
 * The page-scoped highlight services of the Link page for component specs (the Reader, the panel
 * and the page now read them): a `HighlightsApi` that has no highlights, the real store and
 * services. Pass `api` to give the list something.
 */
export function provideHighlightsForTest(api?: Partial<HighlightsApi>): Provider[] {
  const fake: HighlightsApi = {
    list: () => of({ items: [] }),
    create: () => EMPTY,
    update: () => EMPTY,
    remove: () => of(undefined),
    ...api,
  };
  return [
    { provide: HIGHLIGHTS_API, useValue: fake },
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
