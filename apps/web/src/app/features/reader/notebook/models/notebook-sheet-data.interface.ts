import type { Injector } from '@angular/core';
import type { NotebookSource } from './notebook-source.interface';

/**
 * What the phone sheet gets. A dialog is opened from the root injector and cannot reach the
 * page's providers (`HighlightsStore`, `NotebookService`), so the page's own injector comes along
 * and the panel inside the sheet is created with it.
 */
export interface NotebookSheetData {
  injector: Injector;
  source: NotebookSource;
}
