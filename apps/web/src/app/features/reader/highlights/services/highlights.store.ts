import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import {
  HIGHLIGHT_ERROR_MESSAGE,
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  type CreateHighlightRequest,
  type Highlight,
  type ReaderText,
} from '@shelfmark/contracts';
import { TOAST_KIND, ToastService } from '@shelfmark/ui';
import { firstValueFrom } from 'rxjs';
import { hasApiMessage } from '../../../../core/api/api-error';
import { Translate } from '../../../../core/i18n/translate.service';
import { UndoToastService } from '../../../../core/undo/undo-toast.service';
import { HighlightsChange } from '../../../highlights/services/highlights-change.service';
import { HighlightHint } from './highlight-hint.service';
import { HIGHLIGHTS_API } from '../models/highlights-api.const';
import type { HighlightsState } from '../models/highlights-state.interface';
import { blockNumberAt } from '../utils/block-number-at';
import { highlightErrorKey } from '../utils/highlight-error-key';
import { highlightMarks, highlightNotes } from '../utils/highlight-marks';
import { normaliseNote } from '../utils/normalise-note';
import { placeHighlights } from '../utils/place-highlights';

const initialState: HighlightsState = {
  linkId: null,
  canonical: null,
  items: [],
  loading: false,
  failed: false,
  activeId: null,
  staleSerial: 0,
};

/** An id the server has not given yet (an optimistic highlight). */
const PENDING_PREFIX = 'pending-';
let nextPending = 0;

/**
 * The highlights of the link on the Link page (Reader next, ADR 0063), page-scoped
 * (`provideLibraryPage()`): the list for one link and the canonical text it refers to. Create is
 * optimistic (the mark shows at once, a failure takes it back with a toast) and offers
 * "Highlight saved · Undo"; a note edit and Remove are optimistic with rollback. `load` is called
 * by the Reader once the article is there; a late answer for another link is dropped.
 */
export const HighlightsStore = signalStore(
  withState(initialState),
  withComputed((store) => {
    const placed = computed(() => placeHighlights(store.items(), store.canonical()));
    return {
      placed,
      count: computed(() => store.items().length),
      /** In the text, in reading order. */
      inText: computed(() => placed().filter((item) => item.range !== null)),
      /** "Not in the current copy". */
      orphaned: computed(() => placed().filter((item) => item.range === null)),
      marks: computed(() => highlightMarks(placed(), store.activeId())),
      notes: computed(() => highlightNotes(placed(), store.canonical(), store.activeId())),
    };
  }),
  withMethods((store) => {
    const api = inject(HIGHLIGHTS_API);
    const undoToast = inject(UndoToastService);
    const toasts = inject(ToastService);
    const translate = inject(Translate);
    const change = inject(HighlightsChange);
    const hint = inject(HighlightHint);
    // Bumped by every load and clear: a late list of an older load is dropped.
    let generation = 0;
    // The create requests on their way, by pending id (Undo and edits wait for the real id).
    const creating = new Map<string, Promise<Highlight | null>>();
    // Note edits of one highlight run one after the other.
    const noteQueue = new Map<string, Promise<unknown>>();
    // Removals waiting for the end of their Undo window: a reload leaves them out of the list.
    const removing = new Set<string>();

    /** Still the link the request was made for (a switch to another link drops its effects). */
    function onLink(linkId: string): boolean {
      return store.linkId() === linkId;
    }

    /** Tells the app the link's new summary (count and first passage) from the list on screen. */
    function announce(linkId: string): void {
      if (!onLink(linkId)) {
        change.changed();
        return;
      }
      const items = store.items();
      change.changed({
        linkId,
        count: items.length,
        first: items[0]?.text.slice(0, HIGHLIGHT_LIMIT.SummaryFirstMax) ?? null,
      });
    }

    function isPending(id: string): boolean {
      return id.startsWith(PENDING_PREFIX);
    }

    function failure(error: unknown): void {
      toasts.show({
        kind: TOAST_KIND.Danger,
        title: translate.t(highlightErrorKey(error)),
      });
    }

    /** Swaps one item for another; an id that is already in the list (the reload had it) once. */
    function replaceItem(id: string, next: Highlight): void {
      patchState(store, (state) => {
        const seen = new Set<string>();
        const items = state.items
          .map((item) => (item.id === id ? next : item))
          .filter((item) => !seen.has(item.id) && seen.add(item.id));
        return { items, activeId: state.activeId === id ? next.id : state.activeId };
      });
    }

    function removeItem(id: string): void {
      patchState(store, (state) => ({
        items: state.items.filter((item) => item.id !== id),
        activeId: state.activeId === id ? null : state.activeId,
      }));
    }

    function insertInOrder(item: Highlight): void {
      patchState(store, (state) => {
        const index = state.items.findIndex(
          (other) => !other.anchored || other.startOffset > item.startOffset,
        );
        const items = [...state.items];
        items.splice(index === -1 ? items.length : index, 0, item);
        return { items };
      });
    }

    /** The list of a link; highlights still on their way stay in it. */
    async function reload(linkId: string, started: number): Promise<void> {
      try {
        const response = await firstValueFrom(api.list(linkId));
        if (started === generation) {
          patchState(store, (state) => ({
            items: [
              ...response.items.filter((item) => !removing.has(item.id)),
              ...state.items.filter((item) => isPending(item.id)),
            ],
            loading: false,
            failed: false,
          }));
        }
      } catch {
        if (started === generation) {
          patchState(store, { loading: false, failed: store.items().length === 0 });
        }
      }
    }

    /** Sends the create request; the pending item is replaced by the answer or taken back. */
    async function send(
      pending: Highlight,
      request: CreateHighlightRequest,
    ): Promise<Highlight | null> {
      const { linkId } = pending;
      try {
        const created = await firstValueFrom(api.create(linkId, request));
        if (onLink(linkId)) {
          replaceItem(pending.id, created);
        }
        announce(linkId);
        return created;
      } catch (error) {
        if (onLink(linkId)) {
          removeItem(pending.id);
          failure(error);
          if (hasApiMessage(error, HIGHLIGHT_ERROR_MESSAGE.Stale)) {
            // The copy changed under the reader (ADR 0063): read both again.
            generation += 1;
            patchState(store, (state) => ({ staleSerial: state.staleSerial + 1 }));
            void reload(linkId, generation);
          }
        }
        return null;
      }
    }

    async function editNote(id: string, note: string): Promise<boolean> {
      const settled = creating.get(id);
      if (settled) {
        const created = await settled;
        return created ? updateHighlightNote(created.id, note) : false;
      }
      const before = store.items().find((item) => item.id === id);
      if (!before || before.origin !== HIGHLIGHT_ORIGIN.Own) {
        return false;
      }
      const { linkId } = before;
      replaceItem(id, { ...before, note: normaliseNote(note) });
      try {
        const saved = await firstValueFrom(api.update(before.id, { note: normaliseNote(note) }));
        if (onLink(linkId)) {
          replaceItem(id, saved);
        }
        return true;
      } catch (error) {
        if (onLink(linkId)) {
          replaceItem(id, before);
          failure(error);
        }
        return false;
      }
    }

    function updateHighlightNote(id: string, note: string): Promise<boolean> {
      const run = (noteQueue.get(id) ?? Promise.resolve()).then(() => editNote(id, note));
      noteQueue.set(
        id,
        run.catch(() => false),
      );
      return run;
    }

    /** Puts a removed highlight back where it was (a failed or undone remove). */
    function putBack(index: number, item: Highlight): void {
      patchState(store, (current) => {
        if (current.items.some((other) => other.id === item.id)) {
          return {};
        }
        const items = [...current.items];
        items.splice(Math.min(index, items.length), 0, item);
        return { items };
      });
    }

    /** Sends the remove; a failure puts the highlight back with a toast. */
    async function commitRemove(index: number, before: Highlight): Promise<boolean> {
      const { id, linkId } = before;
      try {
        await firstValueFrom(api.remove(id));
        announce(linkId);
        return true;
      } catch (error) {
        if (onLink(linkId)) {
          putBack(index, before);
          failure(error);
        }
        return false;
      }
    }

    /**
     * Takes the highlight (and its note) out of the list at once. A remove by the person shows
     * "Highlight removed" with Undo and sends the request only when the window ends (a closed tab
     * keeps the highlight); a `quiet` one (the Undo of a create) is sent right away.
     */
    async function removeHighlight(id: string, quiet = false): Promise<boolean> {
      const pending = creating.get(id);
      if (pending) {
        const created = await pending;
        return created ? removeHighlight(created.id, quiet) : false;
      }
      const state = store.items();
      const index = state.findIndex((item) => item.id === id);
      const before = state[index];
      if (!before) {
        return false;
      }
      removeItem(id);
      if (quiet) {
        return commitRemove(index, before);
      }
      removing.add(id);
      undoToast.show({
        title: translate.t('highlights.toast.removed'),
        detail: before.text,
        actionLabel: translate.t('highlights.toast.undo'),
        onUndo: () => {
          removing.delete(id);
          if (onLink(before.linkId)) {
            putBack(index, before);
          }
        },
        onExpire: () => {
          removing.delete(id);
          void commitRemove(index, before);
        },
      });
      return true;
    }

    /** Undo of a create: the store's own remove, or straight to the API when the link changed. */
    async function undoCreate(created: Highlight): Promise<void> {
      if (store.items().some((item) => item.id === created.id)) {
        await removeHighlight(created.id, true);
        return;
      }
      try {
        await firstValueFrom(api.remove(created.id));
        change.changed();
      } catch {
        // Gone already, or the page is not reachable: nothing more to undo here.
      }
    }

    return {
      /**
       * Shows the highlights of `linkId` against the canonical text of its copy. The same link
       * again (the article was read again) keeps what is on screen, the active item and the
       * highlights on their way, and only refreshes the list.
       */
      load(linkId: string, canonical: ReaderText): void {
        generation += 1;
        if (store.linkId() === linkId) {
          patchState(store, { canonical });
        } else {
          creating.clear();
          noteQueue.clear();
          patchState(store, {
            ...initialState,
            staleSerial: store.staleSerial(),
            linkId,
            canonical,
            loading: true,
          });
        }
        void reload(linkId, generation);
      },

      /** Forgets everything (no link, or the page has no text). */
      clear(): void {
        generation += 1;
        creating.clear();
        noteQueue.clear();
        patchState(store, { ...initialState, staleSerial: store.staleSerial() });
      },

      setActive(id: string | null): void {
        patchState(store, { activeId: id });
      },

      /**
       * Highlights a passage: the mark shows at once. `undo` shows "Highlight saved · Undo" (the
       * Highlight button; the Note button opens the editor instead). Resolves with the saved
       * highlight, `null` when it was refused.
       */
      async create(
        request: CreateHighlightRequest,
        options: { undo: boolean },
      ): Promise<Highlight | null> {
        const linkId = store.linkId();
        const canonical = store.canonical();
        if (linkId === null || canonical === null) {
          return null;
        }
        nextPending += 1;
        const now = new Date().toISOString();
        const pending: Highlight = {
          id: `${PENDING_PREFIX}${nextPending}`,
          linkId,
          text: request.text,
          note: normaliseNote(request.note),
          origin: HIGHLIGHT_ORIGIN.Own,
          fromName: null,
          anchored: true,
          startOffset: request.startOffset,
          endOffset: request.endOffset,
          blockNumber: blockNumberAt(canonical.segments, request.startOffset),
          createdAt: now,
          updatedAt: now,
        };
        insertInOrder(pending);
        // The first highlight is made: the Reader's hint has done its job.
        hint.dismiss();
        patchState(store, { activeId: pending.id });
        const sending = send(pending, request);
        creating.set(pending.id, sending);
        if (options.undo) {
          undoToast.show({
            kind: TOAST_KIND.Success,
            title: translate.t('highlights.toast.saved'),
            actionLabel: translate.t('highlights.toast.undo'),
            onUndo: () => {
              void sending.then((created) => (created ? undoCreate(created) : undefined));
            },
          });
        }
        const created = await sending;
        creating.delete(pending.id);
        return created;
      },

      /** Sets the note of an own highlight (blank removes it); a failure puts the old note back. */
      updateNote: updateHighlightNote,

      /** Removes a highlight (own or received); a failure brings it back. */
      remove: removeHighlight,
    };
  }),
);
