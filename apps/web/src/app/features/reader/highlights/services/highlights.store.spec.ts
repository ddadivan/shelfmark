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
import { HighlightsStore } from './highlights.store';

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

  it('removes and brings the highlight back to its place when it fails', async () => {
    const { store, api } = setup([
      highlightOf({ id: 'a', startOffset: 0, endOffset: 4, text: 'How ' }),
      highlightOf({ id: 'b', startOffset: ROT_AT, endOffset: ROT_AT + 8 }),
    ]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(await store.remove('a')).toBe(true);
    expect(store.items().map((item) => item.id)).toEqual(['b']);

    api.remove.mockReturnValueOnce(throwError(() => mockHttpError(500)));
    expect(await store.remove('b')).toBe(false);
    expect(store.items().map((item) => item.id)).toEqual(['b']);
  });

  it('forgets everything on clear', async () => {
    const { store } = setup([highlightOf()]);
    store.load('link-1', canonical);
    await vi.waitFor(() => expect(store.count()).toBe(1));
    store.clear();
    expect(store.count()).toBe(0);
    expect(store.linkId()).toBeNull();
  });
});
