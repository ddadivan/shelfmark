import type { Provider } from '@angular/core';
import { LibraryBulkService } from './library-bulk.service';
import { LibraryDragService } from './library-drag.service';
import { LibraryFeedService } from './library-feed.service';
import { LibraryFilterService } from './library-filter.service';
import { LibraryHeadService } from './library-head.service';
import { LibraryFolderService } from './library-folder.service';
import { LibrarySelectionService } from './library-selection.service';
import { SplitFeedStore } from './split-feed.store';
import { SplitRelatedService } from './split-related.service';
import { SplitViewService } from './split-view.service';
import { LinkPreviewService } from '../../link-preview/services/link-preview.service';
import { HighlightSelectionService } from '../../reader/highlights/services/highlight-selection.service';
import { HighlightsStore } from '../../reader/highlights/services/highlights.store';
import { NotebookActionsService } from '../../reader/notebook/services/notebook-actions.service';
import { NotebookService } from '../../reader/notebook/services/notebook.service';
import { OpenAtHighlight } from '../../highlights/services/open-at-highlight.service';
import { PreviewReaderService } from '../../link-preview/services/preview-reader.service';

/**
 * The page-scoped services of one library page (#338). They are `autoProvided: false`, so each
 * page instance gets its own copy and injecting one outside a page fails loudly.
 */
export function provideLibraryPage(): Provider[] {
  return [
    LibraryFilterService,
    LibraryFeedService,
    LibraryHeadService,
    LibraryFolderService,
    LibrarySelectionService,
    LibraryBulkService,
    LibraryDragService,
    SplitViewService,
    SplitRelatedService,
    SplitFeedStore,
    LinkPreviewService,
    PreviewReaderService,
    HighlightsStore,
    NotebookService,
    NotebookActionsService,
    HighlightSelectionService,
    OpenAtHighlight,
  ];
}
