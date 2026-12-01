import { inject, Injector, type Type } from '@angular/core';
import { defer, from, switchMap, type Observable } from 'rxjs';
import type { HighlightsLibraryApi } from '../models/highlights-library-api.interface';

/**
 * A `HighlightsLibraryApi` that loads the real implementation (the HTTP client or the contract
 * mock) on its first call, so neither is part of the initial bundle (the dev and e2e builds keep
 * that under its budget; the highlights surfaces that use it are all lazy pages and groups).
 * Call it in an injection context.
 */
export function lazyHighlightsLibraryApi(
  load: () => Promise<Type<HighlightsLibraryApi>>,
): HighlightsLibraryApi {
  const injector = inject(Injector);
  const api = (): Observable<HighlightsLibraryApi> =>
    defer(() => from(load())).pipe(switchMap((type) => from([injector.get(type)])));
  return {
    list: (query) => api().pipe(switchMap((real) => real.list(query))),
    articles: (query) => api().pipe(switchMap((real) => real.articles(query))),
    summary: () => api().pipe(switchMap((real) => real.summary())),
    revisit: (exclude) => api().pipe(switchMap((real) => real.revisit(exclude))),
  };
}
