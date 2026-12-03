import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { ToastService, type ToastOptions } from '@shelfmark/ui';
import { NoDropToastService } from './no-drop-toast.service';

function setup() {
  const dismiss = vi.fn();
  const shown: ToastOptions[] = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: TranslocoService, useValue: { translate: (key: string) => `t:${key}` } },
      {
        provide: ToastService,
        useValue: {
          show: (options: ToastOptions) => {
            shown.push(options);
            return { dismiss };
          },
        },
      },
    ],
  });
  return { toast: TestBed.inject(NoDropToastService), shown, dismiss };
}

describe('NoDropToastService', () => {
  it('says why once per place, and a new place replaces the toast', () => {
    const { toast, shown, dismiss } = setup();
    toast.explain('a', 'key.a');
    toast.explain('a', 'key.a');
    expect(shown.map((options) => options.title)).toEqual(['t:key.a']);
    expect(shown[0].duration).toBe(2500);
    toast.explain('b', 'key.b');
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(shown).toHaveLength(2);
  });

  it('explains the places again after clear', () => {
    const { toast, shown, dismiss } = setup();
    toast.explain('a', 'key.a');
    toast.clear();
    expect(dismiss).toHaveBeenCalledTimes(1);
    toast.explain('a', 'key.a');
    expect(shown).toHaveLength(2);
  });
});
