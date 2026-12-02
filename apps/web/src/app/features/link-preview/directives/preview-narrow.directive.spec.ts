import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PREVIEW_HEAD_WIDTH } from '../models/preview-head-width.const';
import { PreviewNarrowDirective } from './preview-narrow.directive';

@Component({
  imports: [PreviewNarrowDirective],
  template: `<div appPreviewNarrow #w="previewNarrow">{{ w.stage() }} {{ w.folded() }}</div>`,
})
class HostComponent {}

describe('PreviewNarrowDirective', () => {
  let callback: ResizeObserverCallback | undefined;

  afterEach(() => {
    vi.unstubAllGlobals();
    callback = undefined;
  });

  function stubObserver(): void {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          callback = cb;
        }
        // The stub only hands the callback to the spec; it observes nothing itself.
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
  }

  /** Renders the host at `px` wide and returns what the directive says: "stage folded". */
  async function stateAt(px: number): Promise<string> {
    stubObserver();
    const fixture = TestBed.createComponent(HostComponent);
    const el = (fixture.nativeElement as HTMLElement).querySelector('div') as HTMLDivElement;
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ width: px } as DOMRect);
    await fixture.whenStable();
    fixture.detectChanges();
    return el.textContent?.trim() ?? '';
  }

  const rem = (n: number): number => n * 16;

  it('walks Full, Icons, Folded and Rows as the width drops (the lines of the container queries)', async () => {
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.Icons))).toBe('full false');
    TestBed.resetTestingModule();
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.Icons) - 1)).toBe('icons false');
    TestBed.resetTestingModule();
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.Folded) - 1)).toBe('folded true');
    TestBed.resetTestingModule();
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.Rows) - 1)).toBe('rows true');
    TestBed.resetTestingModule();
    expect(await stateAt(rem(30))).toBe('rows true');
  });

  it('follows resizes of the host', async () => {
    stubObserver();
    const fixture = TestBed.createComponent(HostComponent);
    const el = (fixture.nativeElement as HTMLElement).querySelector('div') as HTMLDivElement;
    const width = vi.spyOn(el, 'getBoundingClientRect');
    width.mockReturnValue({ width: rem(70) } as DOMRect);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent?.trim()).toBe('full false');

    width.mockReturnValue({ width: rem(40) } as DOMRect);
    callback?.([], {} as ResizeObserver);
    fixture.detectChanges();
    expect(el.textContent?.trim()).toBe('rows true');
  });

  it('is Full before the first measure', () => {
    // No ResizeObserver: nothing is measured, nothing folds.
    vi.stubGlobal('ResizeObserver', undefined);
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('full false');
  });
});
