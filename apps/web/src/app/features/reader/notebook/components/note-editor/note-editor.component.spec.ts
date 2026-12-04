import { TestBed } from '@angular/core/testing';
import { HIGHLIGHT_LIMIT } from '@shelfmark/contracts';
import { loadEnglish, provideTranslocoForTest } from '../../../../../testing/transloco-testing';
import { UnsavedChanges } from '../../../../../core/unsaved/unsaved-changes.service';
import { NoteEditorComponent } from './note-editor.component';

async function setup(note = 'Old note', discard = true) {
  const unsaved = { canDiscard: vi.fn(async (changed: boolean) => !changed || discard) };
  TestBed.configureTestingModule({
    providers: [provideTranslocoForTest(), { provide: UnsavedChanges, useValue: unsaved }],
  });
  await loadEnglish();
  const fixture = TestBed.createComponent(NoteEditorComponent);
  fixture.componentRef.setInput('note', note);
  const saved = vi.fn();
  const cancelled = vi.fn();
  fixture.componentInstance.saved.subscribe(saved);
  fixture.componentInstance.cancelled.subscribe(cancelled);
  await fixture.whenStable();
  const element: HTMLElement = fixture.nativeElement;
  const field = element.querySelector<HTMLTextAreaElement>('textarea')!;
  const type = async (text: string) => {
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const press = (label: string) =>
    [...element.querySelectorAll('button')].find((button) => button.textContent?.includes(label))!;
  return { fixture, element, field, type, press, saved, cancelled, unsaved };
}

describe('NoteEditorComponent', () => {
  it('starts with the note, saves the edited text and cancels', async () => {
    const { field, type, press, saved, cancelled, fixture } = await setup();
    expect(field.value).toBe('Old note');
    await type('Edited');
    press('Save').click();
    expect(saved).toHaveBeenCalledWith('Edited');
    press('Cancel').click();
    expect(cancelled).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('saves with Ctrl+Enter, cancels with Esc and keeps Enter a line break', async () => {
    const { field, type, saved, cancelled } = await setup('');
    await type('Line');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(saved).not.toHaveBeenCalled();
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
    );
    expect(saved).toHaveBeenCalledWith('Line');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => {
      expect(cancelled).toHaveBeenCalledTimes(1);
    });
  });

  it('asks before Esc drops a changed text and stays open on Keep editing', async () => {
    const { field, type, cancelled, unsaved } = await setup('Old note', false);
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => {
      expect(cancelled).toHaveBeenCalledTimes(1);
    });
    expect(unsaved.canDiscard).toHaveBeenLastCalledWith(false);
    await type('Changed');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => {
      expect(unsaved.canDiscard).toHaveBeenLastCalledWith(true);
    });
    expect(cancelled).toHaveBeenCalledTimes(1);
  });

  it('cannot save a note over the limit', async () => {
    const { type, press, saved } = await setup('');
    await type('x'.repeat(HIGHLIGHT_LIMIT.NoteMax + 1));
    expect(press('Save').disabled).toBe(true);
    press('Save').click();
    expect(saved).not.toHaveBeenCalled();
  });
});
