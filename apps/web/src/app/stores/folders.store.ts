import { computed, inject, Injector } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { removeAllEntities, setAllEntities, withEntities } from '@ngrx/signals/entities';
import {
  FOLDER_LIMIT,
  type FolderDeleteMode,
  type FolderResponse,
  type ListFoldersResponse,
} from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { FOLDERS_API } from '../features/links/models/folders-api.const';
import {
  buildFolderTree,
  descendantIds,
  endPosition,
  byName,
  pathTo,
  reorderedSiblings,
} from './folder-tree';
import { LinksStore } from './links.store';
import { PinsStore } from './pins.store';
import type { FoldersState } from './models/folders-state.interface';
import { SessionScope } from '../core/auth/session-scope.service';
import { withRemoteLoad } from './features/with-remote-load';
import { FOLDER_STYLE_KEYS } from './models/folder-style-keys.const';
import type { FolderStyleChange } from './models/folder-style-change.type';
import { pickStyle } from './folder-style';
import { FOLDER_MOVE_OUTCOME } from './models/folder-move-outcome.const';
import type { FolderMoveOutcome } from './models/folder-move-outcome.type';

const initialState: FoldersState = {
  counts: { all: 0, unsorted: 0, favorites: 0 },
  loaded: false,
  loading: false,
  error: false,
};

/**
 * The user's folders as a flat list (the API shape) with the counts of the fixed sidebar rows,
 * cached for the whole app. Create waits for the server; rename, move and reorder are optimistic and
 * roll back on failure; remove updates the folder list and the loaded links. `reset()` (sign-out)
 * forgets everything and drops responses still in flight.
 */
export const FoldersStore = signalStore(
  { providedIn: 'root' },
  withEntities<FolderResponse>(),
  withState<FoldersState>(initialState),
  withRemoteLoad(initialState, { manualEnd: true }),
  withComputed(({ entities, counts }) => ({
    /** The nested tree, siblings in list order (manual position, then name). */
    tree: computed(() => buildFolderTree(entities())),
    count: computed(() => entities().length),
    /** The library holds no link at all (the all-links count is 0; read it once `loaded`). */
    empty: computed(() => counts().all === 0),
    /** The per-user folder limit is reached. */
    atLimit: computed(() => entities().length >= FOLDER_LIMIT.PerUserMax),
  })),
  withMethods((store) => {
    // Resolved on use: the sign-out path injects this store without a `FOLDERS_API` in specs.
    const injector = inject(Injector);
    const api = () => injector.get(FOLDERS_API);
    const read = () => firstValueFrom(api().list());
    const apply = (response: ListFoldersResponse): void => {
      patchState(store, setAllEntities(byName(response.items)), {
        counts: response.counts,
        loaded: true,
        loading: false,
        error: false,
      });
    };
    const fetchAll = (): Promise<void> => store._fetchAll(read, apply);
    store._onSessionEnd(() => patchState(store, removeAllEntities()));

    function replace(id: string, changes: Partial<FolderResponse>): void {
      patchState(
        store,
        setAllEntities(
          byName(
            store
              .entities()
              .map((folder) => (folder.id === id ? { ...folder, ...changes } : folder)),
          ),
        ),
      );
    }

    function setPositions(positions: ReadonlyMap<string, number>): void {
      patchState(
        store,
        setAllEntities(
          byName(
            store.entities().map((folder) => {
              const position = positions.get(folder.id);
              return position === undefined ? folder : { ...folder, position };
            }),
          ),
        ),
      );
    }

    /** Sets the parent of `id` and the positions in `positions` (the new parent's children) at once. */
    function setPlace(
      id: string,
      parentId: string | null,
      positions: ReadonlyMap<string, number>,
    ): void {
      patchState(
        store,
        setAllEntities(
          byName(
            store.entities().map((folder) => {
              const position = positions.get(folder.id);
              const moved = folder.id === id ? { ...folder, parentId } : folder;
              return position === undefined ? moved : { ...moved, position };
            }),
          ),
        ),
      );
    }

    /** The move behind `move` and `moveTo`. */
    async function moveTo(
      id: string,
      parentId: string | null,
      index?: number,
    ): Promise<FolderMoveOutcome> {
      const previous = store.entityMap()[id];
      if (
        !previous ||
        parentId === id ||
        (parentId !== null && descendantIds(store.entities(), id).includes(parentId))
      ) {
        return FOLDER_MOVE_OUTCOME.Failed;
      }
      const token = store._begin();
      const siblings = byName(
        store.entities().filter((other) => other.parentId === parentId && other.id !== id),
      );
      const at =
        index === undefined || parentId === previous.parentId
          ? siblings.length
          : Math.max(0, Math.min(index, siblings.length));
      const placed = at < siblings.length;
      const order = [...siblings.slice(0, at), previous, ...siblings.slice(at)];
      const before = new Map(siblings.map((other) => [other.id, other.position]));
      if (placed) {
        setPlace(id, parentId, new Map(order.map((other, position) => [other.id, position])));
      } else {
        replace(id, {
          parentId,
          position:
            parentId === previous.parentId
              ? previous.position
              : endPosition(store.entities(), parentId, id),
        });
      }
      // Where the API put the folder: the end of the new parent.
      let savedPosition = previous.position;
      try {
        const saved = await firstValueFrom(api().update(id, { parentId }));
        savedPosition = saved.position;
        if (store._isCurrent(token)) {
          // With a place wanted the order request settles the positions: the folder must not
          // flash at the end between the two requests.
          replace(
            id,
            placed
              ? { updatedAt: saved.updatedAt }
              : { updatedAt: saved.updatedAt, position: saved.position },
          );
        }
      } catch {
        // Only while the parent is still the optimistic one: a later move must not be undone.
        if (store._isCurrent(token) && store.entityMap()[id]?.parentId === parentId) {
          setPlace(id, previous.parentId, new Map([...before, [id, previous.position]]));
        }
        store._finish(token);
        return FOLDER_MOVE_OUTCOME.Failed;
      }
      try {
        // The order is sent only while it is still the optimistic one (and the session is the
        // same): a later move or reorder in this parent has its own request.
        const ids = order.map((other) => other.id);
        const now = byName(store.entities().filter((other) => other.parentId === parentId));
        if (
          placed &&
          store._isCurrent(token) &&
          now.length === ids.length &&
          now.every((other, position) => other.id === ids[position])
        ) {
          await firstValueFrom(api().reorder({ parentId, ids }));
        }
        return FOLDER_MOVE_OUTCOME.Placed;
      } catch {
        // In the new parent, at the end where the API put it: the siblings keep their own
        // positions (they may have gaps), the folder takes the one the API answered.
        if (store._isCurrent(token) && store.entityMap()[id]?.parentId === parentId) {
          setPlace(id, parentId, new Map([...before, [id, savedPosition]]));
        }
        return FOLDER_MOVE_OUTCOME.Unplaced;
      } finally {
        store._finish(token);
      }
    }

    return {
      /** Loads the list once; later calls reuse the first request. A failure can be retried. */
      load(): Promise<void> {
        return store._ensureLoaded(read, apply);
      },

      /** Reloads folders and counts after something changed them (a link was saved or deleted). Only once loaded. */
      refresh(): Promise<void> {
        return store.loaded() ? fetchAll() : Promise.resolve();
      },

      /** Ids of every folder below `id` (not `id` itself). */
      descendantIds: (id: string): string[] => descendantIds(store.entities(), id),

      /** The folders from the top level down to `id`, `id` last. */
      pathTo: (id: string): FolderResponse[] => pathTo(store.entities(), id),

      /** "Work / Angular": the names from the top level down to `id`; empty for no or an unknown folder. */
      pathLabel: (id: string | null): string =>
        id === null
          ? ''
          : pathTo(store.entities(), id)
              .map((folder) => folder.name)
              .join(' / '),

      /** Links in `id` and everything below it (the delete dialog). */
      subtreeLinkCount(id: string): number {
        const ids = new Set([id, ...descendantIds(store.entities(), id)]);
        return store
          .entities()
          .filter((folder) => ids.has(folder.id))
          .reduce((sum, folder) => sum + folder.linkCount, 0);
      },

      /** Creates a folder; resolves with it, or `null` when the request failed. */
      async create(name: string, parentId: string | null): Promise<FolderResponse | null> {
        const token = store._begin();
        try {
          const folder = await firstValueFrom(
            api().create(parentId === null ? { name } : { name, parentId }),
          );
          if (!store._isCurrent(token)) {
            return null;
          }
          patchState(store, setAllEntities(byName([...store.entities(), folder])));
          return folder;
        } catch {
          return null;
        } finally {
          store._finish(token);
        }
      },

      /** Renames at once; resolves false (and puts the old name back) when the request fails. */
      async rename(id: string, name: string): Promise<boolean> {
        const previous = store.entityMap()[id];
        if (!previous) {
          return false;
        }
        const token = store._begin();
        replace(id, { name });
        try {
          const saved = await firstValueFrom(api().update(id, { name }));
          if (store._isCurrent(token)) {
            replace(id, { updatedAt: saved.updatedAt });
          }
          return true;
        } catch {
          // Only while the name is still the optimistic one: a later edit must not be undone.
          if (store._isCurrent(token) && store.entityMap()[id]?.name === name) {
            replace(id, { name: previous.name });
          }
          return false;
        } finally {
          store._finish(token);
        }
      },

      /**
       * Sets colour, icon, description and / or cover at once; resolves false (and puts the old
       * values back) when the request fails. `coverUrl` is the picture of a new cover, shown until
       * the server answers its own.
       */
      async setStyle(
        id: string,
        style: FolderStyleChange,
        coverUrl: string | null = null,
      ): Promise<boolean> {
        const previous = store.entityMap()[id];
        if (!previous) {
          return false;
        }
        const keys = FOLDER_STYLE_KEYS.filter((key) => style[key] !== undefined);
        const withCover = (cover: Partial<FolderResponse>): Partial<FolderResponse> =>
          style.coverLinkId === undefined ? {} : cover;
        const token = store._begin();
        replace(id, { ...pickStyle(style, keys), ...withCover({ coverUrl }) });
        try {
          const saved = await firstValueFrom(api().update(id, style));
          if (store._isCurrent(token)) {
            // The server's values (a trimmed description, the cover path) win over the optimistic
            // ones, but only where this edit is still shown: a late answer must not undo a newer one.
            const current = store.entityMap()[id];
            const shown = keys.filter((key) => current?.[key] === style[key]);
            replace(id, {
              ...pickStyle(saved, shown),
              ...(shown.includes('coverLinkId') && { coverUrl: saved.coverUrl }),
              updatedAt: saved.updatedAt,
            });
          }
          return true;
        } catch {
          // Only what is still the optimistic value goes back: a later edit must not be undone.
          if (store._isCurrent(token)) {
            const current = store.entityMap()[id];
            const undo = keys.filter((key) => current?.[key] === style[key]);
            replace(id, {
              ...pickStyle(previous, undo),
              ...(undo.includes('coverLinkId') && { coverUrl: previous.coverUrl }),
            });
          }
          return false;
        } finally {
          store._finish(token);
        }
      },

      /**
       * Moves at once (`null` = top level) to the end of the new parent (the API does the same);
       * resolves false (and moves it back) when the request fails. Moving into itself or a
       * descendant is refused without a request.
       */
      async move(id: string, parentId: string | null): Promise<boolean> {
        return (await moveTo(id, parentId)) !== FOLDER_MOVE_OUTCOME.Failed;
      },

      /**
       * `move` to a place among the other children of the new parent (`index`, counted without the
       * folder; none = the end): one optimistic update shows the folder there, the move is saved,
       * then the sibling order. See `FOLDER_MOVE_OUTCOME` for the three ways it ends.
       */
      moveTo,

      /** The folders that share the parent of `id` (itself included), in order. */
      siblingsOf(id: string): FolderResponse[] {
        const folder = store.entityMap()[id];
        return folder ? store.entities().filter((other) => other.parentId === folder.parentId) : [];
      },

      /**
       * Moves the folder to `toIndex` among its siblings at once (never to another parent);
       * resolves false (and puts the order back) when the request fails.
       */
      async reorder(id: string, toIndex: number): Promise<boolean> {
        const folder = store.entityMap()[id];
        if (!folder) {
          return false;
        }
        const siblings = store.entities().filter((other) => other.parentId === folder.parentId);
        const from = siblings.findIndex((other) => other.id === id);
        const to = Math.max(0, Math.min(toIndex, siblings.length - 1));
        if (from === to) {
          return true;
        }
        const next = reorderedSiblings(siblings, from, to);
        const before = new Map(siblings.map((other) => [other.id, other.position]));
        const wanted = new Map(next.map((other, position) => [other.id, position]));
        const token = store._begin();
        setPositions(wanted);
        try {
          await firstValueFrom(
            api().reorder({ parentId: folder.parentId, ids: next.map((other) => other.id) }),
          );
          return true;
        } catch {
          // Only while the order is still the optimistic one: a later change must not be undone.
          if (
            store._isCurrent(token) &&
            [...wanted].every(([key, position]) => store.entityMap()[key]?.position === position)
          ) {
            setPositions(before);
          }
          return false;
        } finally {
          store._finish(token);
        }
      },

      /**
       * Deletes the folder and its subfolders. On success `beforeApply` runs (the caller can leave
       * the page of a deleted folder), then the folders leave the list and the loaded links follow
       * `mode`; counts are reloaded. Resolves false when the request fails.
       */
      async remove(
        id: string,
        mode: FolderDeleteMode,
        beforeApply?: (doomed: readonly string[]) => Promise<void>,
      ): Promise<boolean> {
        if (!store.entityMap()[id]) {
          return false;
        }
        const token = store._begin();
        const doomed = new Set([id, ...descendantIds(store.entities(), id)]);
        try {
          await firstValueFrom(api().remove(id, mode));
        } catch {
          store._finish(token);
          return false;
        }
        if (!store._isCurrent(token)) {
          return true;
        }
        // The tree may have changed while the request ran (a subfolder created or moved in).
        for (const below of descendantIds(store.entities(), id)) {
          doomed.add(below);
        }
        try {
          await beforeApply?.([...doomed]);
        } catch {
          // The server already deleted the folders: a failing hook (leaving the page) must not
          // keep them in the sidebar.
        } finally {
          if (store._isCurrent(token)) {
            patchState(
              store,
              setAllEntities(store.entities().filter((folder) => !doomed.has(folder.id))),
            );
            injector.get(LinksStore).applyFolderRemoval([...doomed], mode);
            injector.get(PinsStore).dropFolders([...doomed]);
            store._finish(token);
            void fetchAll();
          }
        }
        return true;
      },

      /** Sign-out: forgets everything of this user and drops responses still in flight. */
      reset: (): void => store._endSession(),
    };
  }),
  withHooks({
    onInit() {
      // Resolved on use, so a call goes through the store as it is by then.
      const injector = inject(Injector);
      inject(SessionScope).onEnd(() => injector.get(FoldersStore).reset());
    },
  }),
);
