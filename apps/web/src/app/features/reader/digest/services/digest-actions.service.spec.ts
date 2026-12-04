import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogService, ToastService } from '@shelfmark/ui';
import { Translate } from '../../../../core/i18n/translate.service';
import { HighlightsStore } from '../../highlights/services/highlights.store';
import { NotebookService } from '../../notebook/services/notebook.service';
import { DigestActionsService } from './digest-actions.service';
import { DigestStore } from './digest.store';

function setup(options: { filled: number; saved: boolean; confirm: boolean; unsaved?: boolean }) {
  const confirmFn = vi.fn(() => Promise.resolve(options.confirm));
  const save = vi.fn(() => Promise.resolve(true));
  const bind = vi.fn(() => ({
    linkId: 'old',
    request: { kind: 'key-points', goal: '', points: ['A'], quoteIds: [], source: 'user' },
  }));
  const saveDiscarded = vi.fn(() => Promise.resolve(true));
  const toasts = { show: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      DigestActionsService,
      NotebookService,
      {
        provide: DigestStore,
        useValue: {
          filled: () => options.filled,
          saved: () => (options.saved ? { points: ['x'] } : null),
          canSave: () => true,
          unsaved: () => options.unsaved ?? false,
          save,
          bind,
          saveDiscarded,
        },
      },
      { provide: HighlightsStore, useValue: { items: signal([]) } },
      { provide: DialogService, useValue: { confirm: confirmFn } },
      { provide: ToastService, useValue: toasts },
      { provide: Translate, useValue: { t: (key: string) => key } },
    ],
  });
  return {
    actions: TestBed.inject(DigestActionsService),
    confirmFn,
    save,
    bind,
    saveDiscarded,
    toasts,
  };
}

describe('DigestActionsService', () => {
  it('asks before a save that would remove the stored digest, and saves only when agreed', async () => {
    const declined = setup({ filled: 0, saved: true, confirm: false });
    expect(await declined.actions.save()).toBe(false);
    expect(declined.confirmFn).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'digest.remove.title', destructive: true }),
    );
    expect(declined.save).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const agreed = setup({ filled: 0, saved: true, confirm: true });
    expect(await agreed.actions.save()).toBe(true);
    expect(agreed.save).toHaveBeenCalled();
  });

  it('saves without asking while points are left', async () => {
    const { actions, confirmFn, save } = setup({ filled: 2, saved: true, confirm: false });
    await actions.save();
    expect(confirmFn).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalled();
  });

  it('says unsaved points were not kept on a link switch, and Save keeps them after all', async () => {
    const { actions, toasts, saveDiscarded } = setup({ filled: 1, saved: false, confirm: true });
    actions.bind('next');
    const toast = toasts.show.mock.calls[0]?.[0] as { title: string; action: { run: () => void } };
    expect(toast.title).toBe('digest.discarded');
    toast.action.run();
    await vi.waitFor(() => expect(saveDiscarded).toHaveBeenCalled());
  });

  it('asks the browser before a tab close only while points are unsaved', () => {
    const fire = (): boolean => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    setup({ filled: 1, saved: false, confirm: true, unsaved: false });
    expect(fire()).toBe(false);
    TestBed.resetTestingModule();
    setup({ filled: 1, saved: false, confirm: true, unsaved: true });
    expect(fire()).toBe(true);
    TestBed.resetTestingModule();
    expect(fire()).toBe(false);
  });

  it('lets go of the editor when the page goes, with the Save toast', () => {
    const { bind, toasts } = setup({ filled: 1, saved: false, confirm: true, unsaved: true });
    TestBed.resetTestingModule();
    expect(bind).toHaveBeenCalledWith(null);
    expect(toasts.show).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'digest.discarded' }),
    );
  });
});
