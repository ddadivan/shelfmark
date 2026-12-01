import { InjectionToken } from '@angular/core';
import type { HighlightsApi } from './highlights-api.interface';

/** No default: `provideLinksApi()` registers the implementation, specs provide their own. */
export const HIGHLIGHTS_API = new InjectionToken<HighlightsApi>('HIGHLIGHTS_API');
