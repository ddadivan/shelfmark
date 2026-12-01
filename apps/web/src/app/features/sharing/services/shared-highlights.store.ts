import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { inject } from '@angular/core';
import { SHARE_TOKEN_PATTERN } from '@shelfmark/contracts';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { SHARED_HIGHLIGHTS_API } from '../models/shared-highlights-api.const';
import type { SharedHighlightsState } from '../models/shared-highlights-state.interface';

const initialState: SharedHighlightsState = {
  token: null,
  page: null,
  loading: false,
  notFound: false,
  failed: false,
};

function isNotFound(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === HttpStatusCode.NotFound;
}

/**
 * The data of a shared highlights page (ADR 0063), provided by the page. `load` starts over for a
 * token; an answer that arrives after the token changed is dropped.
 */
export const SharedHighlightsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(SHARED_HIGHLIGHTS_API)) => ({
    async load(token: string): Promise<void> {
      // A token that cannot exist is the same miss, without a request.
      if (!SHARE_TOKEN_PATTERN.test(token)) {
        patchState(store, { ...initialState, token, notFound: true });
        return;
      }
      patchState(store, { ...initialState, token, loading: true });
      try {
        const page = await firstValueFrom(api.page(token));
        if (store.token() === token) patchState(store, { page, loading: false });
      } catch (error) {
        if (store.token() === token) {
          patchState(store, {
            loading: false,
            notFound: isNotFound(error),
            failed: !isNotFound(error),
          });
        }
      }
    },
  })),
);
