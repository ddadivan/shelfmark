import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DIGEST_LIMIT, LINK_LIMIT, type LinkResponse } from '@shelfmark/contracts';
import { DialogService, ToastService } from '@shelfmark/ui';
import { Translate } from '../../../../core/i18n/translate.service';
import { LinkInlineEditService } from '../../../link-preview/services/link-inline-edit.service';
import { LinkPreviewService } from '../../../link-preview/services/link-preview.service';
import { DigestStore } from '../../digest/services/digest.store';
import { NotebookService } from '../../notebook/services/notebook.service';
import type { ArticleAskEntry } from '../models/article-ask-entry.interface';
import { ArticleAskActionsService } from './article-ask-actions.service';

const entry: ArticleAskEntry = {
  id: 1,
  question: 'Why?',
  quote: null,
  state: 'done',
  segments: [{ text: 'Link rot means the page is gone ' }, { cite: 2 }, { text: '.' }],
  turn: { question: 'Why?', answer: 'Link rot means the page is gone [¶2].' },
  truncated: false,
  reason: null,
  allowance: null,
  counted: false,
};

function setup(note: string | null, confirm = true, switchTo: string | null = null) {
  const link = signal({ id: 'l1', title: 'T', note } as LinkResponse);
  const confirmFn = vi.fn(() => {
    // The person opens another link while the dialog is open.
    if (switchTo) {
      link.set({ id: switchTo, title: 'Other', note: 'Other note' } as LinkResponse);
    }
    return Promise.resolve(confirm);
  });
  const saveNote = vi.fn(() => Promise.resolve(true));
  const addPoint = vi.fn(() => true);
  const ensureLoaded = vi.fn(() => Promise.resolve());
  const toasts = { show: vi.fn() };
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn(() => Promise.resolve()) },
    configurable: true,
  });
  TestBed.configureTestingModule({
    providers: [
      ArticleAskActionsService,
      NotebookService,
      { provide: DigestStore, useValue: { addPoint, ensureLoaded, load: signal('ready') } },
      { provide: LinkPreviewService, useValue: { link } },
      { provide: LinkInlineEditService, useValue: { saveNote } },
      { provide: DialogService, useValue: { confirm: confirmFn } },
      { provide: ToastService, useValue: toasts },
      { provide: Translate, useValue: { t: (key: string) => key } },
    ],
  });
  return {
    actions: TestBed.inject(ArticleAskActionsService),
    confirmFn,
    saveNote,
    addPoint,
    ensureLoaded,
    toasts,
  };
}

describe('ArticleAskActionsService', () => {
  it('appends the answer to the end of the note after a confirm, never replacing it', async () => {
    const { actions, confirmFn, saveNote } = setup('My own note');
    expect(await actions.saveAsNote(entry)).toBe(true);
    expect(confirmFn).toHaveBeenCalledTimes(1);
    expect(saveNote).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'l1' }),
      'My own note\n\nLink rot means the page is gone [¶2].',
    );
  });

  it('leaves the note alone when another link is open once the dialog is answered', async () => {
    const { actions, saveNote } = setup('My own note', true, 'l2');
    expect(await actions.saveAsNote(entry)).toBe(false);
    expect(saveNote).not.toHaveBeenCalled();
  });

  it('writes the answer alone into an empty note', async () => {
    const { actions, saveNote } = setup(null);
    await actions.saveAsNote(entry);
    expect(saveNote).toHaveBeenCalledWith(
      expect.anything(),
      'Link rot means the page is gone [¶2].',
    );
  });

  it('writes nothing when the confirm is declined', async () => {
    const { actions, saveNote } = setup('Note', false);
    expect(await actions.saveAsNote(entry)).toBe(false);
    expect(saveNote).not.toHaveBeenCalled();
  });

  it('says so and writes nothing when the note would pass its limit', async () => {
    const { actions, confirmFn, saveNote } = setup('x'.repeat(LINK_LIMIT.NoteMax - 5));
    expect(await actions.saveAsNote(entry)).toBe(false);
    expect(saveNote).not.toHaveBeenCalled();
    expect(confirmFn).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'articleAsk.note.tooLongTitle',
        confirmLabel: 'articleAsk.note.copyAnswer',
      }),
    );
  });

  it('adds the answer to the digest without its markers, cut to a point, after the Digest was read', async () => {
    const { actions, addPoint, ensureLoaded, toasts } = setup(null);
    await actions.addToDigest(entry);
    expect(ensureLoaded).toHaveBeenCalled();
    expect(addPoint).toHaveBeenCalledWith('Link rot means the page is gone.');
    expect(toasts.show).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' }));
  });

  it('warns when the digest is full', async () => {
    const { actions, addPoint, toasts } = setup(null);
    addPoint.mockReturnValueOnce(false);
    await actions.addToDigest(entry);
    expect(toasts.show).toHaveBeenCalledWith(expect.objectContaining({ kind: 'warn' }));
    expect(DIGEST_LIMIT.PointsMax).toBe(12);
  });

  it('copies the answer with its markers', async () => {
    const { actions } = setup(null);
    await actions.copy(entry);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      'Link rot means the page is gone [¶2].',
    );
  });
});
