import { InjectionToken } from '@angular/core';
import type { HighlightsLibraryApi } from './highlights-library-api.interface';

/** No default: `provideLinksApi()` registers the implementation, specs provide their own. */
export const HIGHLIGHTS_LIBRARY_API = new InjectionToken<HighlightsLibraryApi>(
  'HIGHLIGHTS_LIBRARY_API',
);
