import { TestBed } from '@angular/core/testing';
import { UnsavedChanges } from './unsaved-changes.service';
import { UnsavedDialogs } from './unsaved-dialogs.service';

function setup(discard: boolean) {
  const changes = { canDiscard: vi.fn(async (unsaved: boolean) => !unsaved || discard) };
  TestBed.configureTestingModule({ providers: [{ provide: UnsavedChanges, useValue: changes }] });
  return { dialogs: TestBed.inject(UnsavedDialogs), changes };
}

function entry(unsaved: boolean, isClosing = false) {
  return { ref: { close: vi.fn(), isClosing }, unsaved: () => unsaved };
}

describe('UnsavedDialogs', () => {
  it('lets a navigation through when no form dialog is open', async () => {
    const { dialogs, changes } = setup(false);
    expect(await dialogs.canNavigate()).toBe(true);
    expect(changes.canDiscard).not.toHaveBeenCalled();
  });

  it('closes an untouched form dialog and lets the navigation through', async () => {
    const { dialogs, changes } = setup(false);
    const form = entry(false);
    dialogs.register(form);
    expect(await dialogs.canNavigate()).toBe(true);
    expect(changes.canDiscard).toHaveBeenCalledWith(false);
    expect(form.ref.close).toHaveBeenCalled();
  });

  it('keeps the dialog and cancels the navigation on Keep editing', async () => {
    const { dialogs } = setup(false);
    const form = entry(true);
    dialogs.register(form);
    expect(await dialogs.canNavigate()).toBe(false);
    expect(form.ref.close).not.toHaveBeenCalled();
  });

  it('closes the dialog on Discard and forgets it', async () => {
    const { dialogs, changes } = setup(true);
    const form = entry(true);
    dialogs.register(form);
    expect(await dialogs.canNavigate()).toBe(true);
    expect(form.ref.close).toHaveBeenCalledTimes(1);
    expect(await dialogs.canNavigate()).toBe(true);
    expect(changes.canDiscard).toHaveBeenCalledTimes(1);
  });

  it('does not ask about a dialog on its way out or one that was forgotten', async () => {
    const { dialogs, changes } = setup(false);
    dialogs.register(entry(true, true));
    const forget = dialogs.register(entry(true));
    forget();
    expect(await dialogs.canNavigate()).toBe(true);
    expect(changes.canDiscard).not.toHaveBeenCalled();
  });
});
