import { TestBed } from '@angular/core/testing';
import {
  FOLDER_DELETE_MODE,
  FOLDER_LIMIT,
  type FolderResponse,
  type ListFoldersResponse,
} from '@shelfmark/contracts';
import { MOCK_FOLDERS, MOCK_LIBRARY_COUNTS, MOCK_LINKS } from '@shelfmark/contracts/testing';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { FOLDERS_API } from '../features/links/models/folders-api.const';
import type { FoldersApi } from '../features/links/models/folders-api.interface';
import { LINKS_API } from '../features/links/models/links-api.const';
import type { LinksApi } from '../features/links/models/links-api.interface';
import { LINKS_SCOPE } from '../features/links/models/links-scope.const';
import { FoldersStore } from './folders.store';
import { FOLDER_MOVE_OUTCOME } from './models/folder-move-outcome.const';
import { LinksStore } from './links.store';

function folder(id: string, parentId: string | null, linkCount = 0): FolderResponse {
  return { ...MOCK_FOLDERS[0], id, parentId, name: id, linkCount };
}

// a (1 link) -> b (2 links) -> c (3 links); d at the top (4 links)
const LIST: ListFoldersResponse = {
  items: [folder('a', null, 1), folder('b', 'a', 2), folder('c', 'b', 3), folder('d', null, 4)],
  counts: MOCK_LIBRARY_COUNTS,
};

function setup(overrides: Partial<FoldersApi> = {}) {
  const api = {
    list: vi.fn<FoldersApi['list']>(() => of(LIST)),
    create: vi.fn<FoldersApi['create']>((request) =>
      of({ ...folder('new', request.parentId ?? null), name: request.name }),
    ),
    update: vi.fn<FoldersApi['update']>((id) => of({ ...folder(id, null), updatedAt: 'later' })),
    remove: vi.fn<FoldersApi['remove']>(() => of(undefined)),
    reorder: vi.fn<FoldersApi['reorder']>(() => of(LIST)),
    ...overrides,
  };
  const linksApi = {
    list: vi.fn<LinksApi['list']>(() =>
      of({
        items: [
          { ...MOCK_LINKS[0], id: 'l1', folderId: 'b' },
          { ...MOCK_LINKS[0], id: 'l2', folderId: 'd' },
          { ...MOCK_LINKS[0], id: 'l3', folderId: null },
        ],
        nextCursor: null,
        pinned: [],
      }),
    ),
    recent: vi.fn<LinksApi['recent']>(() => of({ items: [] })),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: FOLDERS_API, useValue: api },
      { provide: LINKS_API, useValue: linksApi },
    ],
  });
  return { api, store: TestBed.inject(FoldersStore) };
}

const names = (store: InstanceType<typeof FoldersStore>) => store.entities().map((item) => item.id);

describe('FoldersStore', () => {
  describe('load', () => {
    it('loads the list, the counts and the tree', async () => {
      const { store } = setup();

      await store.load();

      expect(store.loaded()).toBe(true);
      expect(store.counts()).toEqual(MOCK_LIBRARY_COUNTS);
      expect(store.tree().map((node) => node.folder.id)).toEqual(['a', 'd']);
      expect(store.tree()[0].children[0].children[0].folder.id).toBe('c');
    });

    it('is empty while no link is counted and not once the list has some', async () => {
      const { store } = setup();
      expect(store.empty()).toBe(true);

      await store.load();

      expect(store.counts().all).toBeGreaterThan(0);
      expect(store.empty()).toBe(false);
    });

    it('asks once for concurrent and later calls', async () => {
      const { api, store } = setup();

      await Promise.all([store.load(), store.load()]);
      await store.load();

      expect(api.list).toHaveBeenCalledTimes(1);
    });

    it('flags a failed first load and retries on the next call', async () => {
      const list = vi
        .fn<FoldersApi['list']>()
        .mockReturnValueOnce(throwError(() => new Error('down')))
        .mockReturnValue(of(LIST));
      const { store } = setup({ list });

      await store.load();
      expect(store.error()).toBe(true);
      expect(store.loaded()).toBe(false);

      await store.load();
      expect(store.error()).toBe(false);
      expect(store.loaded()).toBe(true);
    });

    it('keeps the list when a refresh fails', async () => {
      const list = vi
        .fn<FoldersApi['list']>()
        .mockReturnValueOnce(of(LIST))
        .mockReturnValue(throwError(() => new Error('down')));
      const { store } = setup({ list });
      await store.load();

      await store.refresh();

      expect(store.error()).toBe(false);
      expect(names(store)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('does not refresh before the first load', async () => {
      const { api, store } = setup();

      await store.refresh();

      expect(api.list).not.toHaveBeenCalled();
    });
  });

  describe('tree helpers', () => {
    it('answers descendants, the path and the subtree link count', async () => {
      const { store } = setup();
      await store.load();

      expect(store.descendantIds('a')).toEqual(['b', 'c']);
      expect(store.pathTo('c').map((item) => item.id)).toEqual(['a', 'b', 'c']);
      expect(store.subtreeLinkCount('a')).toBe(6);
      expect(store.subtreeLinkCount('d')).toBe(4);
    });

    it('labels a folder by its path and gives nothing for none or an unknown one', async () => {
      const { store } = setup();
      await store.load();

      expect(store.pathLabel('c')).toBe(
        store
          .pathTo('c')
          .map((item) => item.name)
          .join(' / '),
      );
      expect(store.pathLabel('c')).toContain(' / ');
      expect(store.pathLabel(null)).toBe('');
      expect(store.pathLabel('missing')).toBe('');
    });

    it('reports the per-user limit', async () => {
      const items = Array.from({ length: FOLDER_LIMIT.PerUserMax }, (_, i) =>
        folder(`f${i}`, null),
      );
      const { store } = setup({ list: () => of({ items, counts: MOCK_LIBRARY_COUNTS }) });

      await store.load();

      expect(store.atLimit()).toBe(true);
    });
  });

  describe('create', () => {
    it('waits for the server, then adds the folder in name order', async () => {
      const pending = new Subject<FolderResponse>();
      const { api, store } = setup({ create: vi.fn(() => pending) });
      await store.load();

      const result = store.create('aa', 'a');
      expect(names(store)).toEqual(['a', 'b', 'c', 'd']);
      pending.next({ ...folder('x', 'a'), name: 'aa' });
      pending.complete();

      expect((await result)?.id).toBe('x');
      expect(names(store)).toEqual(['a', 'x', 'b', 'c', 'd']);
      expect(api.create).toHaveBeenCalledWith({ name: 'aa', parentId: 'a' });
    });

    it('leaves out the parent for a top-level folder', async () => {
      const { api, store } = setup();
      await store.load();

      await store.create('root', null);

      expect(api.create).toHaveBeenCalledWith({ name: 'root' });
    });

    it('resolves null and changes nothing when the request fails', async () => {
      const { store } = setup({ create: () => throwError(() => new Error('no')) });
      await store.load();

      expect(await store.create('x', null)).toBeNull();
      expect(names(store)).toEqual(['a', 'b', 'c', 'd']);
    });
  });

  describe('rename', () => {
    it('shows the new name at once and keeps it when saved', async () => {
      const pending = new Subject<FolderResponse>();
      const { store } = setup({ update: vi.fn(() => pending) });
      await store.load();

      const result = store.rename('d', 'zzz');
      expect(store.entityMap()['d'].name).toBe('zzz');
      pending.next({ ...folder('d', null), name: 'zzz', updatedAt: 'later' });
      pending.complete();

      expect(await result).toBe(true);
      expect(store.entityMap()['d'].updatedAt).toBe('later');
      expect(names(store)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('puts the old name back when the request fails', async () => {
      const { store } = setup({ update: () => throwError(() => new Error('no')) });
      await store.load();

      expect(await store.rename('a', 'zzz')).toBe(false);
      expect(store.entityMap()['a'].name).toBe('a');
    });

    it('refuses an unknown folder', async () => {
      const { api, store } = setup();
      await store.load();

      expect(await store.rename('nope', 'x')).toBe(false);
      expect(api.update).not.toHaveBeenCalled();
    });
  });

  describe('move', () => {
    it('moves at once and keeps it when saved', async () => {
      const { api, store } = setup();
      await store.load();

      expect(await store.move('c', null)).toBe(true);

      expect(store.entityMap()['c'].parentId).toBeNull();
      expect(api.update).toHaveBeenCalledWith('c', { parentId: null });
    });

    it('moves it back when the request fails', async () => {
      const { store } = setup({ update: () => throwError(() => new Error('no')) });
      await store.load();

      expect(await store.move('c', 'd')).toBe(false);
      expect(store.entityMap()['c'].parentId).toBe('b');
    });

    it.each([
      ['itself', 'a'],
      ['a child', 'b'],
      ['a deeper descendant', 'c'],
    ])('refuses to move a folder into %s without a request', async (_, target) => {
      const { api, store } = setup();
      await store.load();

      expect(await store.move('a', target)).toBe(false);

      expect(api.update).not.toHaveBeenCalled();
      expect(store.entityMap()['a'].parentId).toBeNull();
    });
  });

  describe('move to the end', () => {
    it('places a moved folder after the last folder of its new parent', async () => {
      const ordered: ListFoldersResponse = {
        items: [
          { ...folder('x', null), position: 0 },
          { ...folder('y', 'x'), position: 3 },
          { ...folder('z', null), position: 1 },
        ],
        counts: MOCK_LIBRARY_COUNTS,
      };
      const saved = new Subject<FolderResponse>();
      const { store } = setup({ list: () => of(ordered), update: () => saved });
      await store.load();

      const done = store.move('z', 'x');
      expect(store.entityMap()['z'].position).toBe(4);
      saved.next({ ...folder('z', 'x'), position: 4 });
      saved.complete();
      expect(await done).toBe(true);
      expect(store.siblingsOf('y').map((item) => item.id)).toEqual(['y', 'z']);
    });
  });

  describe('move to a place among the new siblings', () => {
    // p -> q, r, s (in this order); t at the top.
    const list: ListFoldersResponse = {
      items: [
        { ...folder('p', null), position: 0 },
        { ...folder('q', 'p'), position: 0 },
        { ...folder('r', 'p'), position: 1 },
        { ...folder('s', 'p'), position: 2 },
        { ...folder('t', null), position: 1 },
      ],
      counts: MOCK_LIBRARY_COUNTS,
    };
    const ids = (store: { siblingsOf(id: string): FolderResponse[] }, id: string) =>
      store.siblingsOf(id).map((item) => item.id);

    it('shows the place at once (never at the end) and saves the parent, then the order', async () => {
      const saved = new Subject<FolderResponse>();
      const update = vi.fn<FoldersApi['update']>(() => saved);
      const ordered = new Subject<ListFoldersResponse>();
      const reorder = vi.fn<FoldersApi['reorder']>(() => ordered);
      const { store } = setup({ list: () => of(list), update, reorder });
      await store.load();

      const done = store.moveTo('t', 'p', 1);
      // Before any answer: already between q and r.
      expect(ids(store, 'q')).toEqual(['q', 't', 'r', 's']);
      saved.next({ ...folder('t', 'p'), position: 3 });
      saved.complete();
      // The move is saved, the order is not yet: still no flash at the end.
      await Promise.resolve();
      expect(ids(store, 'q')).toEqual(['q', 't', 'r', 's']);
      ordered.next(list);
      ordered.complete();

      expect(await done).toBe(FOLDER_MOVE_OUTCOME.Placed);
      expect(update).toHaveBeenCalledWith('t', { parentId: 'p' });
      expect(reorder).toHaveBeenCalledWith({ parentId: 'p', ids: ['q', 't', 'r', 's'] });
      expect(ids(store, 'q')).toEqual(['q', 't', 'r', 's']);
    });

    it('moves to the first place and clamps an index past the end', async () => {
      const { api, store } = setup({ list: () => of(list) });
      await store.load();

      expect(await store.moveTo('t', 'p', 0)).toBe(FOLDER_MOVE_OUTCOME.Placed);
      expect(ids(store, 'q')).toEqual(['t', 'q', 'r', 's']);
      expect(await store.moveTo('t', null, 9)).toBe(FOLDER_MOVE_OUTCOME.Placed);
      expect(store.tree().map((node) => node.folder.id)).toEqual(['p', 't']);
      // At the end of the top level nothing needs ordering: one request less.
      expect(api.reorder).toHaveBeenCalledTimes(1);
    });

    it('sends no order for the end of the new parent', async () => {
      const { api, store } = setup({
        list: () => of(list),
        update: () => of({ ...folder('t', 'p'), position: 3 }),
      });
      await store.load();

      expect(await store.moveTo('t', 'p', 3)).toBe(FOLDER_MOVE_OUTCOME.Placed);
      expect(api.reorder).not.toHaveBeenCalled();
      expect(ids(store, 'q')).toEqual(['q', 'r', 's', 't']);
    });

    it('puts the parent and the old positions back when the move fails', async () => {
      const { api, store } = setup({
        list: () => of(list),
        update: () => throwError(() => new Error('no')),
      });
      await store.load();

      expect(await store.moveTo('t', 'p', 1)).toBe(FOLDER_MOVE_OUTCOME.Failed);

      expect(store.entityMap()['t']).toMatchObject({ parentId: null, position: 1 });
      expect(ids(store, 'q')).toEqual(['q', 'r', 's']);
      expect(store.entityMap()['r'].position).toBe(1);
      expect(api.reorder).not.toHaveBeenCalled();
    });

    it('keeps the folder in the new parent at the end the API gave it, siblings with gaps untouched, when only the order fails', async () => {
      const gapped: ListFoldersResponse = {
        items: [
          { ...folder('p', null), position: 0 },
          { ...folder('q', 'p'), position: 0 },
          { ...folder('r', 'p'), position: 2 },
          { ...folder('s', 'p'), position: 5 },
          { ...folder('t', null), position: 1 },
        ],
        counts: MOCK_LIBRARY_COUNTS,
      };
      const { store } = setup({
        list: () => of(gapped),
        update: () => of({ ...folder('t', 'p'), position: 6 }),
        reorder: () => throwError(() => new Error('no')),
      });
      await store.load();

      expect(await store.moveTo('t', 'p', 1)).toBe(FOLDER_MOVE_OUTCOME.Unplaced);

      expect(store.entityMap()['t'].parentId).toBe('p');
      expect(ids(store, 'q')).toEqual(['q', 'r', 's', 't']);
      expect(store.entityMap()['r'].position).toBe(2);
      expect(store.entityMap()['s'].position).toBe(5);
      expect(store.entityMap()['t'].position).toBe(6);
    });

    it('sends no order when a later change superseded the move', async () => {
      const saved = new Subject<FolderResponse>();
      const reorder = vi.fn<FoldersApi['reorder']>(() => of(list));
      const { store } = setup({ list: () => of(list), update: () => saved, reorder });
      await store.load();

      const done = store.moveTo('t', 'p', 1);
      expect(await store.reorder('q', 1)).toBe(true);
      reorder.mockClear();
      saved.next({ ...folder('t', 'p'), position: 3 });
      saved.complete();

      expect(await done).toBe(FOLDER_MOVE_OUTCOME.Placed);
      expect(reorder).not.toHaveBeenCalled();
    });
  });

  describe('reorder', () => {
    // Top level: a, d (both position 0, so by name) — moving d first swaps them.
    it('moves at once among the siblings and sends the whole sibling order', async () => {
      const { api, store } = setup();
      await store.load();

      expect(await store.reorder('d', 0)).toBe(true);

      expect(store.tree().map((node) => node.folder.id)).toEqual(['d', 'a']);
      expect(api.reorder).toHaveBeenCalledWith({ parentId: null, ids: ['d', 'a'] });
      expect(store.entityMap()['b'].parentId).toBe('a');
    });

    it('reorders inside one parent and never changes a parent', async () => {
      const list: ListFoldersResponse = {
        items: [folder('p', null), folder('q', 'p'), folder('r', 'p'), folder('s', 'p')],
        counts: MOCK_LIBRARY_COUNTS,
      };
      const { api, store } = setup({ list: () => of(list) });
      await store.load();

      expect(await store.reorder('q', 5)).toBe(true);

      expect(store.siblingsOf('q').map((item) => item.id)).toEqual(['r', 's', 'q']);
      expect(api.reorder).toHaveBeenCalledWith({ parentId: 'p', ids: ['r', 's', 'q'] });
      expect(store.entities().every((item) => item.id === 'p' || item.parentId === 'p')).toBe(true);
    });

    it('sends nothing when the place does not change, refuses an unknown folder', async () => {
      const { api, store } = setup();
      await store.load();

      expect(await store.reorder('a', 0)).toBe(true);
      expect(await store.reorder('nope', 0)).toBe(false);
      expect(api.reorder).not.toHaveBeenCalled();
    });

    it('puts the old order back when the request fails', async () => {
      const { store } = setup({ reorder: () => throwError(() => new Error('no')) });
      await store.load();

      expect(await store.reorder('d', 0)).toBe(false);

      expect(store.tree().map((node) => node.folder.id)).toEqual(['a', 'd']);
    });

    it('does not undo a later reorder when an earlier one fails', async () => {
      const first = new Subject<ListFoldersResponse>();
      let calls = 0;
      const { store } = setup({
        reorder: () => (++calls === 1 ? first : of(LIST)),
      });
      await store.load();

      const failing = store.reorder('d', 0);
      expect(await store.reorder('a', 0)).toBe(true);
      first.error(new Error('no'));

      expect(await failing).toBe(false);
      expect(store.tree().map((node) => node.folder.id)).toEqual(['a', 'd']);
      expect(store.entityMap()['a'].position).toBe(0);
      expect(store.entityMap()['d'].position).toBe(1);
    });
  });

  describe('remove', () => {
    it('deletes the subtree, tells the links store and reloads the counts', async () => {
      const after: ListFoldersResponse = {
        items: [folder('d', null, 4)],
        counts: { all: 9, unsorted: 8, favorites: 7 },
      };
      const list = vi
        .fn<FoldersApi['list']>()
        .mockReturnValueOnce(of(LIST))
        .mockReturnValue(of(after));
      const { api, store } = setup({ list });
      await store.load();
      const links = TestBed.inject(LinksStore);
      links.setFilter({ scope: LINKS_SCOPE.All });

      expect(await store.remove('a', FOLDER_DELETE_MODE.MoveToUnsorted)).toBe(true);

      expect(api.remove).toHaveBeenCalledWith('a', 'move-to-unsorted');
      expect(names(store)).toEqual(['d']);
      expect(links.entityMap()['l1'].folderId).toBeNull();
      expect(links.entityMap()['l2'].folderId).toBe('d');
      await vi.waitFor(() => {
        expect(store.counts()).toEqual(after.counts);
      });
      expect(api.list).toHaveBeenCalledTimes(2);
    });

    it('drops the links of the subtree in delete mode', async () => {
      const { store } = setup();
      await store.load();
      const links = TestBed.inject(LinksStore);
      links.setFilter({ scope: LINKS_SCOPE.All });

      await store.remove('a', FOLDER_DELETE_MODE.DeleteLinks);

      expect(links.entities().map((link) => link.id)).toEqual(['l2', 'l3']);
    });

    it('changes nothing when the request fails', async () => {
      const { store } = setup({ remove: () => throwError(() => new Error('no')) });
      await store.load();

      expect(await store.remove('a', FOLDER_DELETE_MODE.DeleteLinks)).toBe(false);
      expect(names(store)).toEqual(['a', 'b', 'c', 'd']);
    });
  });

  describe('overlapping requests', () => {
    it('does not let a list requested before a create overwrite it', async () => {
      const stale = new Subject<ListFoldersResponse>();
      const created = folder('x', null);
      const list = vi
        .fn<FoldersApi['list']>()
        .mockReturnValueOnce(of(LIST))
        .mockReturnValueOnce(stale)
        .mockReturnValue(of({ ...LIST, items: [...LIST.items, created] }));
      const { store } = setup({ list, create: () => of(created) });
      await store.load();

      const refreshing = store.refresh();
      await store.create('x', null);
      stale.next(LIST);
      stale.complete();
      await refreshing;

      expect(names(store)).toEqual(['a', 'b', 'c', 'd', 'x']);
      expect(list).toHaveBeenCalledTimes(3);
    });

    it('waits for a running mutation before asking again', async () => {
      const stale = new Subject<ListFoldersResponse>();
      const pending = new Subject<FolderResponse>();
      const list = vi
        .fn<FoldersApi['list']>()
        .mockReturnValueOnce(of(LIST))
        .mockReturnValueOnce(stale)
        .mockReturnValue(of(LIST));
      const { store } = setup({ list, update: () => pending });
      await store.load();

      const renaming = store.rename('d', 'zzz');
      const refreshing = store.refresh();
      stale.next(LIST);
      stale.complete();
      await refreshing;
      expect(store.entityMap()['d'].name).toBe('zzz');
      expect(list).toHaveBeenCalledTimes(2);

      pending.next({ ...folder('d', null), name: 'zzz', updatedAt: 'later' });
      pending.complete();
      await renaming;
      await vi.waitFor(() => {
        expect(list).toHaveBeenCalledTimes(3);
      });
    });

    it('does not undo a later rename when an earlier one fails', async () => {
      const first = new Subject<FolderResponse>();
      const second = new Subject<FolderResponse>();
      const update = vi
        .fn<FoldersApi['update']>()
        .mockReturnValueOnce(first)
        .mockReturnValueOnce(second);
      const { store } = setup({ update });
      await store.load();

      const one = store.rename('a', 'first');
      const two = store.rename('a', 'second');
      first.error(new Error('no'));
      expect(await one).toBe(false);
      second.next({ ...folder('a', null), name: 'second' });
      second.complete();
      await two;

      expect(store.entityMap()['a'].name).toBe('second');
    });

    it('does not undo a later move when an earlier one fails', async () => {
      const first = new Subject<FolderResponse>();
      const update = vi
        .fn<FoldersApi['update']>()
        .mockReturnValueOnce(first)
        .mockReturnValueOnce(of(folder('c', 'a')));
      const { store } = setup({ update });
      await store.load();

      const one = store.move('c', 'd');
      await store.move('c', 'a');
      first.error(new Error('no'));
      await one;

      expect(store.entityMap()['c'].parentId).toBe('a');
    });

    it('deletes what was moved into the folder while the request ran', async () => {
      const removal = new Subject<void>();
      const list = vi
        .fn<FoldersApi['list']>()
        .mockReturnValueOnce(of(LIST))
        .mockReturnValue(of({ items: [], counts: MOCK_LIBRARY_COUNTS }));
      const { store } = setup({ list, remove: () => removal });
      await store.load();

      const removing = store.remove('a', FOLDER_DELETE_MODE.MoveToUnsorted);
      await store.move('d', 'a');
      const afterMove = names(store);
      removal.next();
      removal.complete();
      await removing;

      // The reload answers with the server's list (empty here); the local removal came first.
      expect(afterMove).toEqual(['a', 'b', 'c', 'd']);
      expect(store.entityMap()['d']).toBeUndefined();
      expect(names(store)).toEqual([]);
    });

    it('runs beforeApply after the server answered and before the folders go', async () => {
      const { store } = setup();
      await store.load();
      let seen: string[] = [];

      await store.remove('a', FOLDER_DELETE_MODE.MoveToUnsorted, (doomed) => {
        seen = [...doomed, ...names(store)];
        return Promise.resolve();
      });

      expect(seen).toEqual(['a', 'b', 'c', 'a', 'b', 'c', 'd']);
    });

    it('still removes the folders from the list when the beforeApply hook fails', async () => {
      const list = vi
        .fn<FoldersApi['list']>()
        .mockReturnValueOnce(of(LIST))
        .mockReturnValue(of({ items: [folder('d', null, 4)], counts: MOCK_LIBRARY_COUNTS }));
      const { store } = setup({ list });
      await store.load();
      const links = TestBed.inject(LinksStore);
      links.setFilter({ scope: LINKS_SCOPE.All });

      expect(
        await store.remove('a', FOLDER_DELETE_MODE.DeleteLinks, () =>
          Promise.reject(new Error('navigation failed')),
        ),
      ).toBe(true);

      expect(names(store)).toEqual(['d']);
      expect(links.entities().map((link) => link.id)).toEqual(['l2', 'l3']);
    });

    it('does not apply a removal that finishes after the reset', async () => {
      const removal = new Subject<void>();
      const { store } = setup({ remove: () => removal });
      await store.load();
      const links = TestBed.inject(LinksStore);
      const applied = vi.spyOn(links, 'applyFolderRemoval');

      const removing = store.remove('a', FOLDER_DELETE_MODE.DeleteLinks);
      store.reset();
      removal.next();
      removal.complete();

      expect(await removing).toBe(true);
      expect(applied).not.toHaveBeenCalled();
      expect(store.count()).toBe(0);
      expect(store.loaded()).toBe(false);
    });
  });

  describe('reset', () => {
    it('forgets everything', async () => {
      const { store } = setup();
      await store.load();

      store.reset();

      expect(store.loaded()).toBe(false);
      expect(store.count()).toBe(0);
      expect(store.counts()).toEqual({ all: 0, unsorted: 0, favorites: 0 });
    });

    it('drops a list that arrives after the reset', async () => {
      const pending = new Subject<ListFoldersResponse>();
      const { store } = setup({ list: () => pending });
      const loading = store.load();

      store.reset();
      pending.next(LIST);
      pending.complete();
      await loading;

      expect(store.loaded()).toBe(false);
      expect(store.count()).toBe(0);
    });

    it('drops a created folder that arrives after the reset', async () => {
      const pending = new Subject<FolderResponse>();
      const { store } = setup({ create: () => pending });
      await store.load();

      const result = store.create('late', null);
      store.reset();
      pending.next(folder('late', null));
      pending.complete();

      expect(await result).toBeNull();
      expect(store.count()).toBe(0);
    });

    it('does not put a rolled-back name into the next session', async () => {
      const pending = new Subject<FolderResponse>();
      const { store } = setup({ update: () => pending });
      await store.load();

      const result = store.rename('a', 'zzz');
      store.reset();
      pending.error(new Error('no'));

      expect(await result).toBe(false);
      expect(store.count()).toBe(0);
    });
  });

  it('shows a pending first load', () => {
    const { store } = setup({ list: () => NEVER });

    void store.load();

    expect(store.loading()).toBe(true);
  });
});
