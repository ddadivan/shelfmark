import { TestBed } from '@angular/core/testing';
import {
  HIGHLIGHT_ERROR_MESSAGE,
  type CreateHighlightRequest,
  type Highlight,
} from '@shelfmark/contracts';
import { ToastService } from '@shelfmark/ui';
import { Subject, of, throwError } from 'rxjs';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { Translate } from '../../../../core/i18n/translate.service';
import { UndoToastService } from '../../../../core/undo/undo-toast.service';
import { fixtureText, highlightOf } from '../../../../../testing/highlights-fixture';
import { HIGHLIGHTS_API } from '../models/highlights-api.const';
import type { HighlightsApi } from '../models/highlights-api.interface';
import { HighlightsChange } from '../../../highlights/services/highlights-change.service';
import { HighlightsStore } from './highlights.store';
import type { Mock } from 'vitest';
import type { UndoToastOptions } from '../../../../core/undo/models/undo-toast-options.interface';

const canonical = fixtureText();
const ROT_AT = canonical.text.indexOf('link rot');
const REQUEST: CreateHighlightRequest = {
  startOffset: ROT_AT,
  endOffset: ROT_AT + 8,
  text: 'link rot',
};

function setup(items: Highlight[] = []) {
  const api = {
    list: vi.fn(() => of({ items })),
    create: vi.fn((linkId: string, request: CreateHighlightRequest) =>
      of(
        highlightOf({
          id: 'server-1',
          linkId,
          text: request.text,
          startOffset: request.startOffset,
          endOffset: request.endOffset,
          note: request.note ?? null,
        }),
      ),
    ),
    update: vi.fn((id: string, request: { note: string | null }) =>
      of(highlightOf({ id, note: request.note })),
    ),
    remove: vi.fn(() => of(undefined)),
  } satisfies HighlightsApi;
  const undo = { show: vi.fn() };
  const toasts = { show: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      HighlightsStore,
      { provide: HIGHLIGHTS_API, useValue: api },
      { provide: UndoToastService, useValue: undo },
      { provide: ToastService, useValue: toasts },
      { provide: Translate, useValue: { t: (key: string) => key } },
    ],
  });
  const store = TestBed.inject(HighlightsStore);
  return { store, api, undo, toasts };
}

/** The options of the newest Undo toast. */
function lastToast(undo: { show: Mock }): UndoToastOptions {
  const options = undo.show.mock.calls.at(-1)?.[0] as UndoToastOptions | undefined;
  if (!options) {
    throw new Error('no undo toast');
  }
  return options;
}

describe('HighlightsStore', () => {
  it('loads the highlights of a link and splits those the copy no longer holds', async () => {
    const { store, api } = setup([
      highlightOf({ id: 'a', startOffset: ROT_AT, endOffset: ROT_AT + 8 }),
      highlightOf({ id: 'gone', anchored: false, text: 'old words' }),
    ]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(api.list).toHaveBeenCalledWith('link-1');
    expect(store.count()).toBe(2);
    expect(store.inText().map((item) => item.highlight.id)).toEqual(['a']);
    expect(store.orphaned().map((item) => item.highlight.id)).toEqual(['gone']);
    expect(store.marks().map((mark) => mark.id)).toEqual(['a']);
  });

  it('reports a failed load', async () => {
    const { store, api } = setup();
    api.list.mockReturnValueOnce(throwError(() => mockHttpError(500)));
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.failed()).toBe(true));
    expect(store.loading()).toBe(false);
  });

  it('drops a late list of another link', async () => {
    const { store, api } = setup();
    const late = new Subject<{ items: Highlight[] }>();
    api.list.mockReturnValueOnce(late);
    store.load('old', canonical);
    store.load('new', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    late.next({ items: [highlightOf({ id: 'stale' })] });
    expect(store.items()).toEqual([]);
  });

  it('creates optimistically, swaps in the saved one and offers Undo', async () => {
    const { store, api, undo } = setup();
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    const saving = store.create(REQUEST, { undo: true });
    expect(store.items()[0]?.id).toMatch(/^pending-/);
    expect(store.marks()).toHaveLength(1);
    const created = await saving;
    expect(created?.id).toBe('server-1');
    expect(store.items().map((item) => item.id)).toEqual(['server-1']);
    expect(api.create).toHaveBeenCalledWith('link-1', REQUEST);
    expect(undo.show).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'highlights.toast.saved',
        actionLabel: 'highlights.toast.undo',
      }),
    );
  });

  it('Undo removes the highlight, also while it is still on its way', async () => {
    const { store, api, undo } = setup();
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    const reply = new Subject<Highlight>();
    api.create.mockReturnValueOnce(reply);
    const saving = store.create(REQUEST, { undo: true });
    (undo.show.mock.calls[0]?.[0] as { onUndo: () => void }).onUndo();
    reply.next(highlightOf({ id: 'server-1' }));
    reply.complete();
    await saving;
    await vi.waitFor(() => expect(api.remove).toHaveBeenCalledWith('server-1'));
    expect(store.items()).toEqual([]);
  });

  it('takes a refused highlight back and says why', async () => {
    const { store, api, toasts } = setup();
    api.create.mockReturnValueOnce(
      throwError(() => mockHttpError(409, HIGHLIGHT_ERROR_MESSAGE.Stale)),
    );
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(await store.create(REQUEST, { undo: true })).toBeNull();
    expect(store.items()).toEqual([]);
    expect(toasts.show).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'highlights.error.stale' }),
    );
  });

  it('edits a note and puts the old one back when it fails', async () => {
    const { store, api, toasts } = setup([highlightOf({ id: 'a', note: 'Old' })]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(await store.updateNote('a', '  New ')).toBe(true);
    expect(api.update).toHaveBeenCalledWith('a', { note: 'New' });
    expect(store.items()[0]?.note).toBe('New');

    api.update.mockReturnValueOnce(throwError(() => mockHttpError(500)));
    expect(await store.updateNote('a', 'Broken')).toBe(false);
    expect(store.items()[0]?.note).toBe('New');
    expect(toasts.show).toHaveBeenCalled();
  });

  it('does not edit a received highlight', async () => {
    const { store, api } = setup([highlightOf({ id: 'r', origin: 'received', fromName: 'Sam' })]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(await store.updateNote('r', 'x')).toBe(false);
    expect(api.update).not.toHaveBeenCalled();
  });

  it('removes at once with Undo and sends the remove when the window ends', async () => {
    const { store, api, undo } = setup([
      highlightOf({ id: 'a', startOffset: 0, endOffset: 4, text: 'How ' }),
      highlightOf({ id: 'b', startOffset: ROT_AT, endOffset: ROT_AT + 8 }),
    ]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(await store.remove('a')).toBe(true);
    expect(store.items().map((item) => item.id)).toEqual(['b']);
    expect(lastToast(undo)).toMatchObject({
      title: 'highlights.toast.removed',
      detail: 'How ',
      actionLabel: 'highlights.toast.undo',
    });
    expect(api.remove).not.toHaveBeenCalled();
    lastToast(undo).onExpire?.();
    await vi.waitFor(() => expect(api.remove).toHaveBeenCalledWith('a'));
  });

  it('Undo of a remove puts the highlight back in its place and sends nothing', async () => {
    const { store, api, undo } = setup([
      highlightOf({ id: 'a', startOffset: 0, endOffset: 4, text: 'How ' }),
      highlightOf({ id: 'b', startOffset: ROT_AT, endOffset: ROT_AT + 8 }),
    ]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    await store.remove('a');
    lastToast(undo).onUndo();
    expect(store.items().map((item) => item.id)).toEqual(['a', 'b']);
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('leaves a highlight waiting for its Undo window out of a reload', async () => {
    const { store, undo } = setup([
      highlightOf({ id: 'a', startOffset: 0, endOffset: 4, text: 'How ' }),
    ]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    await store.remove('a');
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(store.items()).toEqual([]);
    lastToast(undo).onUndo();
    expect(store.items().map((item) => item.id)).toEqual(['a']);
  });

  it('brings the highlight back to its place when the remove fails', async () => {
    const { store, api, undo, toasts } = setup([
      highlightOf({ id: 'a', startOffset: 0, endOffset: 4, text: 'How ' }),
      highlightOf({ id: 'b', startOffset: ROT_AT, endOffset: ROT_AT + 8 }),
    ]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    api.remove.mockReturnValueOnce(throwError(() => mockHttpError(500)));
    await store.remove('b');
    expect(store.items().map((item) => item.id)).toEqual(['a']);
    lastToast(undo).onExpire?.();
    await vi.waitFor(() => expect(store.items().map((item) => item.id)).toEqual(['a', 'b']));
    expect(toasts.show).toHaveBeenCalled();
  });

  it('forgets everything on clear', async () => {
    const { store } = setup([highlightOf()]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.count()).toBe(1));
    store.clear();
    expect(store.count()).toBe(0);
    expect(store.linkId()).toBeNull();
  });

  it('Undo after a link switch removes the highlight through the API', async () => {
    const { store, api, undo } = setup();
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    const reply = new Subject<Highlight>();
    api.create.mockReturnValueOnce(reply);
    const saving = store.create(REQUEST, { undo: true });
    store.load('link-2', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    reply.next(highlightOf({ id: 'server-1' }));
    reply.complete();
    await saving;
    // The new link's list never saw it.
    expect(store.items()).toEqual([]);
    (undo.show.mock.calls[0]?.[0] as { onUndo: () => void }).onUndo();
    await vi.waitFor(() => expect(api.remove).toHaveBeenCalledWith('server-1'));
    expect(store.items()).toEqual([]);
  });

  it('keeps a highlight created while the list loads', async () => {
    const { store, api } = setup([
      highlightOf({ id: 'old', startOffset: 0, endOffset: 4, text: 'How ' }),
    ]);
    const list = new Subject<{ items: Highlight[] }>();
    api.list.mockReturnValueOnce(list);
    store.load('link-1', canonical);
    const reply = new Subject<Highlight>();
    api.create.mockReturnValueOnce(reply);
    void store.create(REQUEST, { undo: false });
    list.next({ items: [highlightOf({ id: 'old', startOffset: 0, endOffset: 4, text: 'How ' })] });
    list.complete();
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(store.items().map((item) => item.id)).toEqual([
      'old',
      expect.stringMatching(/^pending-/),
    ]);
    reply.next(highlightOf({ id: 'server-1' }));
    reply.complete();
    await vi.waitFor(() =>
      expect(store.items().map((item) => item.id)).toEqual(['old', 'server-1']),
    );
  });

  it('does not reset for the same link: the items and the active one stay', async () => {
    const { store, api } = setup([highlightOf({ id: 'a' })]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    store.setActive('a');
    api.list.mockReturnValueOnce(of({ items: [highlightOf({ id: 'a', note: 'fresh' })] }));
    store.load('link-1', canonical);
    expect(store.loading()).toBe(false);
    expect(store.items()[0]?.id).toBe('a');
    expect(store.activeId()).toBe('a');
    await vi.waitFor(() => expect(store.items()[0]?.note).toBe('fresh'));
  });

  it('reads everything again when the copy is stale', async () => {
    const { store, api } = setup();
    api.create.mockReturnValueOnce(
      throwError(() => mockHttpError(409, HIGHLIGHT_ERROR_MESSAGE.Stale)),
    );
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    await store.create(REQUEST, { undo: false });
    expect(store.staleSerial()).toBe(1);
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('runs the note edits of one highlight one after the other', async () => {
    const { store, api } = setup([highlightOf({ id: 'a', note: 'Old' })]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    const first = new Subject<Highlight>();
    api.update.mockReturnValueOnce(first);
    const one = store.updateNote('a', 'One');
    const two = store.updateNote('a', 'Two');
    await Promise.resolve();
    expect(api.update).toHaveBeenCalledTimes(1);
    first.next(highlightOf({ id: 'a', note: 'One' }));
    first.complete();
    await one;
    await two;
    expect(api.update.mock.calls.map((call) => call[1].note)).toEqual(['One', 'Two']);
    expect(store.items()[0]?.note).toBe('Two');
  });

  it('puts nothing back and says nothing when a remove fails after a link switch', async () => {
    const { store, api, undo, toasts } = setup([highlightOf({ id: 'a' })]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    const reply = new Subject<undefined>();
    api.remove.mockReturnValueOnce(reply);
    await store.remove('a');
    lastToast(undo).onExpire?.();
    store.load('link-2', canonical);
    reply.error(mockHttpError(500));
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(toasts.show).not.toHaveBeenCalled();
  });

  describe('tells the app the new summary of the link', () => {
    it('after a create: the count and the first passage in reading order', async () => {
      const { store } = setup([
        highlightOf({
          id: 'a',
          text: 'Later passage',
          startOffset: ROT_AT + 20,
          endOffset: ROT_AT + 33,
        }),
      ]);
      store.load('link-1', canonical);
      await vi.waitFor(() => expect(store.loading()).toBe(false));
      const change = TestBed.inject(HighlightsChange);
      const before = change.serial();
      await store.create(REQUEST, { undo: false });
      expect(change.serial()).toBe(before + 1);
      expect(change.last()).toEqual({ linkId: 'link-1', count: 2, first: 'link rot' });
    });

    it('after a remove: one less, and none left is count 0', async () => {
      const { store, undo } = setup([
        highlightOf({ id: 'a', startOffset: ROT_AT, endOffset: ROT_AT + 8 }),
      ]);
      store.load('link-1', canonical);
      await vi.waitFor(() => expect(store.loading()).toBe(false));
      await store.remove('a');
      lastToast(undo).onExpire?.();
      await vi.waitFor(() => expect(TestBed.inject(HighlightsChange).last()?.count).toBe(0));
      expect(TestBed.inject(HighlightsChange).last()).toEqual({
        linkId: 'link-1',
        count: 0,
        first: null,
      });
    });
  });
});
