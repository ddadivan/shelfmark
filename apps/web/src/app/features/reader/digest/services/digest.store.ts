import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import {
  AI_ERROR_MESSAGE,
  DIGEST_DRAFT_STATUS,
  DIGEST_KIND,
  DIGEST_LIMIT,
  DIGEST_SOURCE,
  type DigestKind,
  type DraftDigestRequest,
  type LinkDigest,
} from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { hasApiMessage } from '../../../../core/api/api-error';
import { AiSettingsStore } from '../../../ai/services/ai-settings.store';
import { DIGEST_API } from '../models/digest-api.const';
import { DIGEST_CONFLICT_MESSAGE } from '../models/digest-conflict-message.const';
import { DIGEST_LOAD_STATE } from '../models/digest-load-state.const';
import { DIGEST_NOTICE } from '../models/digest-notice.const';
import type { DigestNotice } from '../models/digest-notice.type';
import type { DigestDiscard } from '../models/digest-discard.interface';
import type { DigestState } from '../models/digest-state.interface';
import { cleanGoal, cleanPoints, digestChanged, digestRequest } from '../utils/digest-editor';

const initialState: DigestState = {
  linkId: null,
  load: DIGEST_LOAD_STATE.Idle,
  saved: null,
  kind: DIGEST_KIND.KeyPoints,
  goal: '',
  points: [],
  quoteIds: [],
  source: DIGEST_SOURCE.User,
  drafting: false,
  saving: false,
  notice: null,
};

/** The editor's fields as the stored Digest has them (the state after a load or a save). */
function editorOf(digest: LinkDigest | null): Partial<DigestState> {
  return digest === null
    ? {
        kind: initialState.kind,
        goal: '',
        points: [],
        quoteIds: [],
        source: DIGEST_SOURCE.User,
      }
    : {
        kind: digest.kind,
        goal: digest.goal,
        points: [...digest.points],
        quoteIds: [...digest.quoteIds],
        source: digest.source,
      };
}

/** Why a draft request failed: the 409 messages tell the cases apart. */
function noticeOf(error: unknown): DigestNotice {
  if (error instanceof HttpErrorResponse && error.status === HttpStatusCode.Conflict) {
    if (hasApiMessage(error, AI_ERROR_MESSAGE.AiOff)) {
      return DIGEST_NOTICE.Off;
    }
    return hasApiMessage(error, DIGEST_CONFLICT_MESSAGE.NoCopy)
      ? DIGEST_NOTICE.NoCopy
      : DIGEST_NOTICE.Busy;
  }
  return DIGEST_NOTICE.Failed;
}

/**
 * The Digest tab of the Notebook (ADR 0063 section 3; page-scoped through `provideLibraryPage()`):
 * the stored Digest of the link on the page and the editor over it: points (edited, added,
 * removed), the kind, the goal and the ticked quotes from the highlights. `bind` points it at a
 * link (a switch forgets the editor); `ensureLoaded` reads the stored Digest once the tab shows.
 * `draft` asks the AI for points (nothing is stored; a draft counts one Ask question unless it
 * fails) and replaces the points; `save` stores the editor (no points removes the stored Digest).
 * Saving is off until the stored Digest was read, so a Digest the person cannot see is never
 * overwritten. An edit by hand makes the points the person's own (`source` `user`).
 */
export const DigestStore = signalStore(
  withState(initialState),
  withComputed((store) => {
    const edit = computed(() => ({
      kind: store.kind(),
      goal: store.goal(),
      points: store.points(),
      quoteIds: store.quoteIds(),
      source: store.source(),
    }));
    const dirty = computed(() => digestChanged(store.saved(), edit()));
    const filled = computed(() => cleanPoints(store.points()).length);
    return {
      dirty,
      /** Points with text. */
      filled,
      /**
       * Typed points a switch, a page leave or a tab close would lose: the stored Digest was read
       * and the editor differs from it with at least one point.
       */
      unsaved: computed(() => store.load() === DIGEST_LOAD_STATE.Ready && dirty() && filled() > 0),
      /** The editor has a Digest and nothing unsaved: the "Saved" mark. */
      isSaved: computed(() => store.saved() !== null && !dirty()),
      pointsFull: computed(() => store.points().length >= DIGEST_LIMIT.PointsMax),
      quotesFull: computed(() => store.quoteIds().length >= DIGEST_LIMIT.QuotesMax),
      canSave: computed(
        () =>
          store.load() === DIGEST_LOAD_STATE.Ready &&
          !store.saving() &&
          !store.drafting() &&
          dirty() &&
          (filled() > 0 || store.saved() !== null),
      ),
      /** A draft can be asked for: the goal kind needs a goal. */
      canDraft: computed(
        () =>
          store.load() === DIGEST_LOAD_STATE.Ready &&
          !store.drafting() &&
          !store.saving() &&
          (store.kind() !== DIGEST_KIND.Goal || cleanGoal(store.kind(), store.goal()) !== ''),
      ),
    };
  }),
  withMethods((store) => {
    const api = inject(DIGEST_API);
    const settings = inject(AiSettingsStore);
    // Bumped by every bind: an answer of an older link or load is dropped.
    let generation = 0;
    // The read in flight, so a second caller waits for it instead of starting another.
    let reading: Promise<void> | null = null;

    /** Still the link and the load the request was made for. */
    const current = (started: number): boolean => started === generation;

    async function load(started: number, linkId: string): Promise<void> {
      patchState(store, { load: DIGEST_LOAD_STATE.Loading });
      try {
        const saved = await firstValueFrom(api.get(linkId));
        if (current(started)) {
          patchState(store, { saved, ...editorOf(saved), load: DIGEST_LOAD_STATE.Ready });
        }
      } catch {
        if (current(started)) {
          patchState(store, { load: DIGEST_LOAD_STATE.Failed });
        }
      }
    }

    function edited(change: Partial<DigestState>): void {
      patchState(store, { ...change, source: DIGEST_SOURCE.User });
    }

    return {
      /**
       * The Digest belongs to `linkId`; another link (or none) forgets the editor and what was
       * loaded. Answers the unsaved edits it let go of (points typed, not saved), `null` when there
       * were none, so the caller can say so and offer to save them.
       */
      bind(linkId: string | null): DigestDiscard | null {
        const before = store.linkId();
        if (before === linkId) {
          return null;
        }
        const lost =
          before !== null && store.unsaved()
            ? {
                linkId: before,
                request: digestRequest({
                  kind: store.kind(),
                  goal: store.goal(),
                  points: store.points(),
                  quoteIds: store.quoteIds(),
                  source: store.source(),
                }),
              }
            : null;
        generation += 1;
        reading = null;
        patchState(store, { ...initialState, linkId });
        return lost;
      },

      /** Stores edits the person left behind (the toast's Save); answers whether it worked. */
      async saveDiscarded(discard: DigestDiscard): Promise<boolean> {
        try {
          await firstValueFrom(api.put(discard.linkId, discard.request));
          return true;
        } catch {
          return false;
        }
      },

      /** Reads the stored Digest once (again after a failure); resolves when it was read or failed. */
      async ensureLoaded(): Promise<void> {
        const linkId = store.linkId();
        if (linkId === null || store.load() === DIGEST_LOAD_STATE.Ready) {
          return;
        }
        if (reading === null) {
          const started = generation;
          reading = load(started, linkId).finally(() => {
            reading = null;
          });
        }
        await reading;
      },

      setKind(kind: DigestKind): void {
        patchState(store, { kind, notice: null });
      },

      setGoal(goal: string): void {
        patchState(store, { goal: goal.slice(0, DIGEST_LIMIT.GoalMax) });
      },

      editPoint(index: number, text: string): void {
        const points = [...store.points()];
        if (index >= 0 && index < points.length) {
          points[index] = text.slice(0, DIGEST_LIMIT.PointMax);
          edited({ points });
        }
      },

      /** Adds a point (empty to type into, or a text); answers whether there was room. */
      addPoint(text = ''): boolean {
        if (store.pointsFull()) {
          return false;
        }
        edited({ points: [...store.points(), text.slice(0, DIGEST_LIMIT.PointMax)] });
        return true;
      },

      removePoint(index: number): void {
        edited({ points: store.points().filter((_, at) => at !== index) });
      },

      /** Ticks or unticks a highlight's quote; ticking stops at `QuotesMax`. */
      toggleQuote(id: string): void {
        const ids = store.quoteIds();
        if (ids.includes(id)) {
          patchState(store, { quoteIds: ids.filter((other) => other !== id) });
        } else if (!store.quotesFull()) {
          patchState(store, { quoteIds: [...ids, id] });
        }
      },

      /** Ticks a highlight's quote ("Add to digest" in its menu); answers whether it is ticked now. */
      addQuote(id: string): boolean {
        if (store.quoteIds().includes(id)) {
          return true;
        }
        if (store.quotesFull()) {
          return false;
        }
        patchState(store, { quoteIds: [...store.quoteIds(), id] });
        return true;
      },

      /**
       * Asks for a draft of the chosen kind. `ready` replaces the points (and the kind and goal it
       * was written for) and marks them as the AI's; `failed`, `quota` and the 409 cases leave the
       * points alone and set the notice. Answers whether points arrived.
       */
      async draft(): Promise<boolean> {
        const linkId = store.linkId();
        if (linkId === null || !store.canDraft()) {
          return false;
        }
        const started = generation;
        const kind = store.kind();
        const request: DraftDigestRequest =
          kind === DIGEST_KIND.Goal ? { kind, goal: cleanGoal(kind, store.goal()) } : { kind };
        patchState(store, { drafting: true, notice: null });
        let arrived = false;
        try {
          const response = await firstValueFrom(api.draft(linkId, request));
          if (!current(started)) {
            return false;
          }
          if (response.status === DIGEST_DRAFT_STATUS.Ready && response.digest) {
            const { digest } = response;
            patchState(store, {
              kind: digest.kind,
              goal: digest.goal,
              points: [...digest.points],
              source: DIGEST_SOURCE.Ai,
              notice: null,
            });
            arrived = true;
          } else {
            patchState(store, {
              notice:
                response.status === DIGEST_DRAFT_STATUS.Quota
                  ? DIGEST_NOTICE.Quota
                  : DIGEST_NOTICE.Failed,
            });
          }
          // A draft counts one Ask question (or none): the lines that show the allowance catch up.
          void settings.refresh();
        } catch (error) {
          if (current(started)) {
            patchState(store, { notice: noticeOf(error) });
          }
        } finally {
          if (current(started)) {
            patchState(store, { drafting: false });
          }
        }
        return arrived;
      },

      /**
       * Stores the editor ("Save to card"); with no point left it removes the stored Digest.
       * Answers whether it worked; a failure keeps the editor.
       */
      async save(): Promise<boolean> {
        const linkId = store.linkId();
        if (linkId === null || !store.canSave()) {
          return false;
        }
        const started = generation;
        const request = digestRequest({
          kind: store.kind(),
          goal: store.goal(),
          points: store.points(),
          quoteIds: store.quoteIds(),
          source: store.source(),
        });
        patchState(store, { saving: true });
        try {
          if (request.points.length === 0) {
            await firstValueFrom(api.remove(linkId));
            if (current(started)) {
              patchState(store, { saved: null, ...editorOf(null) });
            }
          } else {
            const saved = await firstValueFrom(api.put(linkId, request));
            if (current(started)) {
              patchState(store, { saved, ...editorOf(saved) });
            }
          }
          return true;
        } catch {
          return false;
        } finally {
          if (current(started)) {
            patchState(store, { saving: false });
          }
        }
      },
    };
  }),
);
