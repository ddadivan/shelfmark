import { InjectionToken } from '@angular/core';
import type { LinkShareApi } from './link-share-api.interface';

/** No default: `provideLinksApi()` registers the implementation, specs provide their own. */
export const LINK_SHARE_API = new InjectionToken<LinkShareApi>('LINK_SHARE_API');
