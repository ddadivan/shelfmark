import { TestBed } from '@angular/core/testing';
import type { ReaderSelection } from '@shelfmark/ui';
import { ToastService } from '@shelfmark/ui';
import { Subject, of } from 'rxjs';
import { Translate } from '../../../../core/i18n/translate.service';
import { UndoToastService } from '../../../../core/undo/undo-toast.service';
import { fixtureText, highlightOf } from '../../../../../testing/highlights-fixture';
import { provideHighlightsForTest } from '../../../../../testing/highlights-providers';
import { NOTEBOOK_TAB } from '../../notebook/models/notebook-tab.const';
import { NotebookActionsService } from '../../notebook/services/notebook-actions.service';
import { NotebookService } from '../../notebook/services/notebook.service';
import type { CreateHighlightRequest, Highlight } from '@shelfmark/contracts';
import { HighlightSelectionService } from './highlight-selection.service';
import { HighlightsStore } from './highlights.store';

const canonical = fixtureText();
const ROT_AT = canonical.text.indexOf('link rot');

function selection(text: string, start: number): ReaderSelection {
  return {
    start,
    end: start + text.length,
    text,
    rect: { top: 10, left: 10, width: 20, height: 12 },
  };
}

async function setup() {
  const create = vi.fn((linkId: string, request: CreateHighlightRequest) =>
    of(
      highlightOf({
        id: 'server',
        linkId,
        text: request.text,
        startOffset: request.startOffset,
        endOffset: request.endOffset,
      }),
    ),
  );
  const toast = vi.fn();
  const undo = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      ...provideHighlightsForTest({ create }),
      { provide: ToastService, useValue: { show: toast } },
      { provide: UndoToastService, useValue: { show: undo } },
      { provide: Translate, useValue: { t: (key: string) => key } },
    ],
  });
  const store = TestBed.inject(HighlightsStore);
  store.load('link-1', canonical);
  await vi.waitFor(() => expect(store.loading()).toBe(false));
  return {
    service: TestBed.inject(HighlightSelectionService),
    store,
    notebook: TestBed.inject(NotebookService),
    actions: TestBed.inject(NotebookActionsService),
    create,
    toast,
    undo,
  };
}

describe('HighlightSelectionService', () => {
  it('highlights the selection, offers Undo and drops the selection', async () => {
    const { service, create, undo, notebook } = await setup();
    service.select(selection('link rot', ROT_AT));
    await service.highlight();
    expect(create).toHaveBeenCalledWith('link-1', {
      startOffset: ROT_AT,
      endOffset: ROT_AT + 8,
      text: 'link rot',
    });
    expect(undo).toHaveBeenCalledTimes(1);
    expect(service.selection()).toBeNull();
    expect(notebook.open()).toBe(false);
  });

  it('Note highlights and opens the Notebook on that note, without an Undo toast', async () => {
    const { service, undo, notebook, store } = await setup();
    service.select(selection('link rot', ROT_AT));
    await service.note();
    expect(undo).not.toHaveBeenCalled();
    expect(notebook.open()).toBe(true);
    expect(notebook.tab()).toBe(NOTEBOOK_TAB.Highlights);
    expect(notebook.editingId()).toBe('server');
    expect(store.activeId()).toBe('server');
  });

  it('shows the existing highlight instead of a second one over it', async () => {
    const { service, store, notebook, create, toast } = await setup();
    service.select(selection('link rot', ROT_AT));
    await service.highlight();
    create.mockClear();
    toast.mockClear();
    store.setActive(null);
    service.select(selection('call this link', canonical.text.indexOf('call this link')));
    await service.highlight();
    expect(create).not.toHaveBeenCalled();
    expect(store.activeId()).toBe('server');
    expect(notebook.open()).toBe(true);
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'highlights.select.overlap' }),
    );
  });

  it('copies the selected passage', async () => {
    const { service, actions } = await setup();
    const copy = vi.spyOn(actions, 'copyPassage').mockResolvedValue();
    service.select(selection('link rot', ROT_AT));
    await service.copy();
    expect(copy).toHaveBeenCalledWith('link rot');
    expect(service.selection()).toBeNull();
  });

  it('opens the Notebook on a clicked mark', async () => {
    const { service, store, notebook } = await setup();
    service.openMark({ id: 'x', rect: { top: 0, left: 0, width: 1, height: 1 } });
    expect(store.activeId()).toBe('x');
    expect(notebook.open()).toBe(true);
  });

  it('leaves the new link alone when the Note highlight comes back after a switch', async () => {
    const { service, store, notebook, create } = await setup();
    const reply = new Subject<Highlight>();
    create.mockReturnValueOnce(reply);
    service.select(selection('link rot', ROT_AT));
    const saving = service.note();
    store.load('link-2', canonical);
    reply.next(highlightOf({ id: 'late', linkId: 'link-1' }));
    reply.complete();
    await saving;
    expect(notebook.open()).toBe(false);
    expect(notebook.editingId()).toBeNull();
    expect(store.activeId()).toBeNull();
  });
});
