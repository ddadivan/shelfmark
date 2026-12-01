import { InjectionToken } from '@angular/core';
import type { DigestApi } from './digest-api.interface';

/** No default: `provideLinksApi()` registers the implementation, specs provide their own. */
export const DIGEST_API = new InjectionToken<DigestApi>('DIGEST_API');
