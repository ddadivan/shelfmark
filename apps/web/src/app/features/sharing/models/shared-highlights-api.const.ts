import { InjectionToken } from '@angular/core';
import type { SharedHighlightsApi } from './shared-highlights-api.interface';

/** No default: `provideLinksApi()` registers the implementation, specs provide their own. */
export const SHARED_HIGHLIGHTS_API = new InjectionToken<SharedHighlightsApi>(
  'SHARED_HIGHLIGHTS_API',
);
