import { inject, Injector, type Type } from '@angular/core';
import { defer, from, switchMap, type Observable } from 'rxjs';
import type { LinkShareApi } from '../models/link-share-api.interface';

/**
 * A `LinkShareApi` that loads the real implementation (the HTTP client or the contract mock) on
 * its first call, so neither is part of the initial bundle (the e2e build keeps that under its
 * budget). Call it in an injection context.
 */
export function lazyLinkShareApi(load: () => Promise<Type<LinkShareApi>>): LinkShareApi {
  const injector = inject(Injector);
  const api = (): Observable<LinkShareApi> =>
    defer(() => from(load())).pipe(switchMap((type) => from([injector.get(type)])));
  return {
    get: (linkId) => api().pipe(switchMap((real) => real.get(linkId))),
    put: (linkId, request) => api().pipe(switchMap((real) => real.put(linkId, request))),
    stop: (linkId) => api().pipe(switchMap((real) => real.stop(linkId))),
  };
}
