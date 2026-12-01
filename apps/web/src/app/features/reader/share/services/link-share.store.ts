import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, inject, Injector } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import type { UpdateLinkShareRequest } from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { SessionScope } from '../../../../core/auth/session-scope.service';
import { LINK_SHARE_API } from '../models/link-share-api.const';
import { LINK_SHARE_FAILURE } from '../models/link-share-failure.const';
import type { LinkShareFailure } from '../models/link-share-failure.type';
import { LINK_SHARE_OFF } from '../models/link-share-off.const';
import type { LinkShareState } from '../models/link-share-state.interface';

const initialState: LinkShareState = {
  linkId: null,
  share: null,
  loading: false,
  busy: false,
  stopping: false,
  failure: null,
};

function failureOf(error: unknown): LinkShareFailure {
  if (error instanceof HttpErrorResponse) {
    if (error.status === HttpStatusCode.Conflict) return LINK_SHARE_FAILURE.Limit;
    if (error.status === HttpStatusCode.Forbidden) return LINK_SHARE_FAILURE.Demo;
  }
  return LINK_SHARE_FAILURE.Save;
}

/**
 * The one public highlights link of the article the person is working on (ADR 0063 section 4),
 * shared by the Share dialog and the Digest tab's "Show on the shared page" switch, so a change in
 * one shows in the other. Changes wait for the server (no optimistic switch: a guest must never
 * see a page the owner believes is off); a change that arrives while another is on its way is
 * sent right after it, the last one wins. A failure keeps the last known state and sets `failure`.
 */
export const LinkShareStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ share }) => ({
    enabled: computed(() => share()?.enabled ?? false),
    token: computed(() => share()?.token ?? null),
    showDigest: computed(() => share()?.showDigest ?? false),
  })),
  withMethods((store, api = inject(LINK_SHARE_API), injector = inject(Injector)) => {
    let desired: UpdateLinkShareRequest | null = null;
    let flight: Promise<boolean> | null = null;

    async function drain(linkId: string): Promise<boolean> {
      let ok = true;
      patchState(store, { busy: true, failure: null });
      while (desired !== null) {
        const request: UpdateLinkShareRequest = desired;
        desired = null;
        try {
          const share = await firstValueFrom(api.put(linkId, request));
          if (store.linkId() === linkId) patchState(store, { share });
        } catch (error) {
          desired = null;
          ok = false;
          patchState(store, { failure: failureOf(error) });
        }
      }
      patchState(store, { busy: false });
      return ok;
    }

    const methods = {
      /** Reads the share of a link; another link forgets the last one first. */
      async load(linkId: string): Promise<boolean> {
        patchState(store, {
          ...initialState,
          linkId,
          loading: true,
          share: store.linkId() === linkId ? store.share() : null,
        });
        try {
          const share = await firstValueFrom(api.get(linkId));
          if (store.linkId() !== linkId) return false;
          patchState(store, { share, loading: false });
          return true;
        } catch {
          if (store.linkId() === linkId) {
            patchState(store, { loading: false, failure: LINK_SHARE_FAILURE.Load });
          }
          return false;
        }
      },

      /** Creates the share or changes the same one; resolves with whether the last change landed. */
      put(request: UpdateLinkShareRequest): Promise<boolean> {
        const linkId = store.linkId();
        // Nothing is sent while the share is being stopped: it must not come back.
        if (linkId === null || store.stopping()) return Promise.resolve(false);
        desired = request;
        flight ??= drain(linkId).finally(() => (flight = null));
        return flight;
      },

      /** The Digest switch: the same picks and settings with `showDigest` changed. */
      setShowDigest(showDigest: boolean): Promise<boolean> {
        const share = store.share();
        if (share === null || !share.enabled || share.highlightIds.length === 0) {
          return Promise.resolve(false);
        }
        return methods.put({
          highlightIds: share.highlightIds,
          showNotes: share.showNotes,
          showName: share.showName,
          showDigest,
        });
      },

      /**
       * Stops sharing: the page answers "no longer shared" at once and the token never returns. A
       * change on its way finishes first and a queued one is dropped, so none can undo the stop.
       */
      async stop(): Promise<boolean> {
        const linkId = store.linkId();
        if (linkId === null || store.stopping()) return false;
        patchState(store, { stopping: true, failure: null });
        desired = null;
        try {
          await flight?.catch(() => false);
          patchState(store, { busy: true });
          await firstValueFrom(api.stop(linkId), { defaultValue: undefined });
          if (store.linkId() === linkId) patchState(store, { share: LINK_SHARE_OFF });
          return true;
        } catch {
          patchState(store, { failure: LINK_SHARE_FAILURE.Save });
          return false;
        } finally {
          patchState(store, { busy: false, stopping: false });
        }
      },

      clearFailure(): void {
        patchState(store, { failure: null });
      },

      reset(): void {
        desired = null;
        patchState(store, initialState);
      },
    };
    // The share belongs to the signed-in person: forget it when the session ends.
    injector.get(SessionScope).onEnd(() => methods.reset());
    return methods;
  }),
);
