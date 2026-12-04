import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PREVIEW_HEAD_WIDTH } from '../models/preview-head-width.const';
import { PreviewNarrowDirective } from './preview-narrow.directive';

@Component({
  imports: [PreviewNarrowDirective],
  template: `<div appPreviewNarrow #w="previewNarrow">
    {{ w.stage() }} {{ w.folds().wider }} {{ w.folds().details }} {{ w.folds().ask }}
    {{ w.folds().star }}
  </div>`,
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

  /** Renders the host at `px` wide and returns what the directive says: "stage wider details ask star" (the folds). */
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

  const NONE = 'false false false false';
  const ALL = 'true true true true';

  it('walks Full, Icons, Folded and Rows as the width drops (the lines of the container queries)', async () => {
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.Icons))).toBe(`full ${NONE}`);
    TestBed.resetTestingModule();
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.Icons) - 1)).toBe(`icons ${NONE}`);
    TestBed.resetTestingModule();
    // The single row folds all four buttons into ⋯.
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.Folded) - 1)).toBe(`folded ${ALL}`);
    TestBed.resetTestingModule();
    // With the tools on row 2 they are back.
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.Rows) - 1)).toBe(`rows ${NONE}`);
  });

  it('folds back, in order, only what row 2 has no room for', async () => {
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.RowsWider) - 1)).toBe(
      'rows true false false false',
    );
    TestBed.resetTestingModule();
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.RowsDetails) - 1)).toBe(
      'rows true true false false',
    );
    TestBed.resetTestingModule();
    expect(await stateAt(rem(PREVIEW_HEAD_WIDTH.RowsAsk) - 1)).toBe('rows true true true false');
    TestBed.resetTestingModule();
    // The smallest panel the handle allows: the star still fits.
    expect(await stateAt(rem(30))).toBe('rows true true true false');
  });

  it('follows resizes of the host', async () => {
    stubObserver();
    const fixture = TestBed.createComponent(HostComponent);
    const el = (fixture.nativeElement as HTMLElement).querySelector('div') as HTMLDivElement;
    const width = vi.spyOn(el, 'getBoundingClientRect');
    width.mockReturnValue({ width: rem(70) } as DOMRect);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent?.trim()).toBe(`full ${NONE}`);

    width.mockReturnValue({ width: rem(40) } as DOMRect);
    callback?.([], {} as ResizeObserver);
    fixture.detectChanges();
    expect(el.textContent?.trim()).toBe('rows false false false false');
  });

  it('is Full before the first measure', () => {
    // No ResizeObserver: nothing is measured, nothing folds.
    vi.stubGlobal('ResizeObserver', undefined);
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe(`full ${NONE}`);
  });
});
