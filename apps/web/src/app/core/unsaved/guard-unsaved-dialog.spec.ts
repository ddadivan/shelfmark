import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiDialogRef } from '@shelfmark/ui';
import { guardUnsavedDialog } from './guard-unsaved-dialog';
import { UnsavedChanges } from './unsaved-changes.service';
import { UnsavedDialogs } from './unsaved-dialogs.service';

const unsaved = signal(false);

@Component({ template: '' })
class FormDialogComponent {
  constructor() {
    guardUnsavedDialog(() => unsaved());
  }
}

function setup(answer: boolean) {
  let guard: (() => boolean | Promise<boolean>) | null = null;
  const ref = {
    setCloseGuard: vi.fn((next: (() => boolean | Promise<boolean>) | null) => {
      guard = next;
    }),
    close: vi.fn(),
    isClosing: false,
  };
  const changes = { canDiscard: vi.fn(async (dirty: boolean) => !dirty || answer) };
  TestBed.configureTestingModule({
    providers: [
      { provide: UiDialogRef, useValue: ref },
      { provide: UnsavedChanges, useValue: changes },
    ],
  });
  const fixture = TestBed.createComponent(FormDialogComponent);
  return { fixture, changes, ref, guard: () => guard?.() };
}

function beforeUnload(): BeforeUnloadEvent {
  const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
  window.dispatchEvent(event);
  return event;
}

describe('guardUnsavedDialog', () => {
  afterEach(() => {
    unsaved.set(false);
  });

  it('closes without a question while nothing is unsaved', async () => {
    const { guard, changes } = setup(false);
    expect(await guard()).toBe(true);
    expect(changes.canDiscard).toHaveBeenCalledWith(false);
  });

  it('asks while something is unsaved and keeps the dialog on Keep editing', async () => {
    const { guard, changes } = setup(false);
    unsaved.set(true);
    expect(await guard()).toBe(false);
    expect(changes.canDiscard).toHaveBeenCalledWith(true);
  });

  it('asks the browser before a tab close only while something is unsaved', () => {
    const { fixture } = setup(true);
    expect(beforeUnload().defaultPrevented).toBe(false);
    unsaved.set(true);
    expect(beforeUnload().defaultPrevented).toBe(true);
    fixture.destroy();
    expect(beforeUnload().defaultPrevented).toBe(false);
  });

  it('joins the open form dialogs a navigation asks about, until it is destroyed', async () => {
    const { fixture, ref } = setup(true);
    unsaved.set(true);
    const dialogs = TestBed.inject(UnsavedDialogs);
    expect(await dialogs.canNavigate()).toBe(true);
    expect(ref.close).toHaveBeenCalled();
    fixture.destroy();
  });
});
