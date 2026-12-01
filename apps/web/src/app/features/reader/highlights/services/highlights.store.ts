import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import {
  HIGHLIGHT_ORIGIN,
  type CreateHighlightRequest,
  type Highlight,
  type ReaderText,
} from '@shelfmark/contracts';
import { TOAST_KIND, ToastService } from '@shelfmark/ui';
import { firstValueFrom } from 'rxjs';
import { Translate } from '../../../../core/i18n/translate.service';
import { UndoToastService } from '../../../../core/undo/undo-toast.service';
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
    // Bumped by every load and clear: a late response of an older link is dropped.
    let generation = 0;
    // The create requests on their way, by pending id (Undo waits for the real id).
    const creating = new Map<string, Promise<Highlight | null>>();

    function failure(error: unknown): void {
      toasts.show({
        kind: TOAST_KIND.Danger,
        title: translate.t(highlightErrorKey(error)),
      });
    }

    function replaceItem(id: string, next: Highlight): void {
      patchState(store, (state) => ({
        items: state.items.map((item) => (item.id === id ? next : item)),
        activeId: state.activeId === id ? next.id : state.activeId,
      }));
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

    async function reload(linkId: string, started: number): Promise<void> {
      try {
        const response = await firstValueFrom(api.list(linkId));
        if (started === generation) {
          patchState(store, { items: response.items, loading: false });
        }
      } catch {
        if (started === generation) {
          patchState(store, { loading: false, failed: true });
        }
      }
    }

    /** Sends the create request; the pending item is replaced by the answer or taken back. */
    async function send(
      pending: Highlight,
      request: CreateHighlightRequest,
    ): Promise<Highlight | null> {
      const started = generation;
      try {
        const created = await firstValueFrom(api.create(pending.linkId, request));
        if (started !== generation) {
          return created;
        }
        replaceItem(pending.id, created);
        return created;
      } catch (error) {
        if (started === generation) {
          removeItem(pending.id);
          failure(error);
        }
        return null;
      }
    }

    async function updateHighlightNote(id: string, note: string): Promise<boolean> {
      const settled = creating.get(id);
      if (settled) {
        const created = await settled;
        return created ? updateHighlightNote(created.id, note) : false;
      }
      const before = store.items().find((item) => item.id === id);
      if (!before || before.origin !== HIGHLIGHT_ORIGIN.Own) {
        return false;
      }
      const started = generation;
      replaceItem(id, { ...before, note: normaliseNote(note) });
      try {
        const saved = await firstValueFrom(api.update(before.id, { note: normaliseNote(note) }));
        if (started === generation) {
          replaceItem(id, saved);
        }
        return true;
      } catch (error) {
        if (started === generation) {
          replaceItem(id, before);
          failure(error);
        }
        return false;
      }
    }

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
      const started = generation;
      removeItem(id);
      try {
        await firstValueFrom(api.remove(id));
        if (!quiet) {
          toasts.show({ kind: TOAST_KIND.Info, title: translate.t('highlights.toast.removed') });
        }
        return true;
      } catch (error) {
        if (started === generation) {
          patchState(store, (current) => {
            const items = [...current.items];
            items.splice(Math.min(index, items.length), 0, before);
            return { items };
          });
          failure(error);
        }
        return false;
      }
    }

    return {
      /** Shows the highlights of `linkId` against the canonical text of its copy. */
      load(linkId: string, canonical: ReaderText): void {
        generation += 1;
        patchState(store, {
          ...initialState,
          linkId,
          canonical,
          loading: true,
        });
        void reload(linkId, generation);
      },

      /** Forgets everything (no link, or the page has no text). */
      clear(): void {
        generation += 1;
        creating.clear();
        patchState(store, initialState);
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
        patchState(store, { activeId: pending.id });
        const sending = send(pending, request);
        creating.set(pending.id, sending);
        if (options.undo) {
          undoToast.show({
            kind: TOAST_KIND.Success,
            title: translate.t('highlights.toast.saved'),
            actionLabel: translate.t('highlights.toast.undo'),
            onUndo: () => {
              void sending.then((created) =>
                created ? removeHighlight(created.id, true) : undefined,
              );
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
