import type { Provider } from '@angular/core';
import { EMPTY, of } from 'rxjs';
import { HighlightSelectionService } from '../app/features/reader/highlights/services/highlight-selection.service';
import { HighlightsStore } from '../app/features/reader/highlights/services/highlights.store';
import { HIGHLIGHTS_API } from '../app/features/reader/highlights/models/highlights-api.const';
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
