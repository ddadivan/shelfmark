import { TestBed } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { DialogService, type ConfirmDialogConfig } from '@shelfmark/ui';
import { firstValueFrom } from 'rxjs';
import { AppTranslocoLoader } from '../i18n/app-transloco.loader';
import { APP_LANG } from '../i18n/models/app-lang.const';
import { translocoConfig } from '../i18n/transloco.config';
import { UnsavedChanges } from './unsaved-changes.service';

async function setup(answer: () => Promise<boolean>) {
  const dialogs = {
    confirm: vi.fn<(config: ConfirmDialogConfig) => Promise<boolean>>(answer),
  };
  TestBed.configureTestingModule({
    providers: [
      provideTransloco({ config: translocoConfig, loader: AppTranslocoLoader }),
      { provide: DialogService, useValue: dialogs },
    ],
  });
  await firstValueFrom(TestBed.inject(TranslocoService).load(APP_LANG.En));
  return { dialogs, changes: TestBed.inject(UnsavedChanges) };
}

describe('UnsavedChanges', () => {
  it('lets the exit through without asking when nothing is unsaved', async () => {
    const { dialogs, changes } = await setup(async () => false);
    expect(await changes.canDiscard(false)).toBe(true);
    expect(dialogs.confirm).not.toHaveBeenCalled();
  });

  it('asks "Discard changes?" with Keep editing as the safe answer', async () => {
    const { dialogs, changes } = await setup(async () => true);
    expect(await changes.canDiscard(true)).toBe(true);
    expect(dialogs.confirm).toHaveBeenCalledWith({
      title: 'Discard changes?',
      message: 'What you entered here isn’t saved yet. If you close it, it’s gone.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      destructive: true,
    });
  });

  it('answers false for Keep editing', async () => {
    const { changes } = await setup(async () => false);
    expect(await changes.canDiscard(true)).toBe(false);
  });

  it('asks once while a question is open; a second exit shares the answer', async () => {
    let resolve: (value: boolean) => void = () => undefined;
    const { dialogs, changes } = await setup(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    const first = changes.canDiscard(true);
    const second = changes.canDiscard(true);
    resolve(true);
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(dialogs.confirm).toHaveBeenCalledTimes(1);
    // The next exit asks again.
    void changes.canDiscard(true);
    expect(dialogs.confirm).toHaveBeenCalledTimes(2);
  });
});
