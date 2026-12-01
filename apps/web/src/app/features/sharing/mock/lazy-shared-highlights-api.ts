import { inject, Injector, type Type } from '@angular/core';
import { defer, from, switchMap, type Observable } from 'rxjs';
import type { SharedHighlightsApi } from '../models/shared-highlights-api.interface';

/**
 * A `SharedHighlightsApi` that loads the real implementation (the HTTP client or the contract
 * mock) on its first call, so neither is part of the initial bundle. Call it in an injection context.
 */
export function lazySharedHighlightsApi(
  load: () => Promise<Type<SharedHighlightsApi>>,
): SharedHighlightsApi {
  const injector = inject(Injector);
  const api = (): Observable<SharedHighlightsApi> =>
    defer(() => from(load())).pipe(switchMap((type) => from([injector.get(type)])));
  return {
    page: (token) => api().pipe(switchMap((real) => real.page(token))),
    save: (token) => api().pipe(switchMap((real) => real.save(token))),
  };
}
