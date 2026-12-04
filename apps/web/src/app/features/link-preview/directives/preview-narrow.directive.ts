import { Directive, ElementRef, computed, inject, input } from '@angular/core';
import { UiResizeDirective } from '@shelfmark/ui';
import { PREVIEW_HEAD_STAGE } from '../models/preview-head-stage.const';
import type { PreviewHeadFolds } from '../models/preview-head-folds.interface';
import type { PreviewHeadStage } from '../models/preview-head-stage.type';
import type { PreviewHeadWidths } from '../models/preview-head-widths.interface';
import { PREVIEW_HEAD_WIDTH } from '../models/preview-head-width.const';

/**
 * Says how far the preview head has folded and which buttons went into ⋯ for the width of its
 * host (the preview panel or the pushed page), on the same lines its stylesheet draws with
 * container queries (`PREVIEW_HEAD_WIDTH`). The ⋯ menu offers what the head folded away. The width comes from
 * `uiResize` (a `ResizeObserver` that follows the window and the resize handle; nothing runs
 * without one).
 */
@Directive({
  selector: '[appPreviewNarrow]',
  exportAs: 'previewNarrow',
  hostDirectives: [UiResizeDirective],
})
export class PreviewNarrowDirective {
  /** The stage lines, in rem; the panel's by default. */
  readonly widths = input<PreviewHeadWidths, PreviewHeadWidths | ''>(PREVIEW_HEAD_WIDTH, {
    alias: 'appPreviewNarrow',
    // The bare attribute (`appPreviewNarrow`) is the empty string: the panel's lines.
    transform: (value) => (value === '' ? PREVIEW_HEAD_WIDTH : value),
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly resize = inject(UiResizeDirective);

  /** The host's width in rem of the root font size; `Infinity` before the first measure. */
  private readonly remWidth = computed(() => {
    const size = this.resize.size();
    if (size === undefined) {
      return Number.POSITIVE_INFINITY;
    }
    const doc = this.host.ownerDocument;
    const rem =
      parseFloat(doc.defaultView?.getComputedStyle(doc.documentElement).fontSize ?? '') || 16;
    return size.width / rem;
  });

  /** The stage for the host's current width; `Full` until the first measure. */
  readonly stage = computed<PreviewHeadStage>(() => {
    const width = this.remWidth();
    const lines = this.widths();
    if (width < lines.Rows) {
      return PREVIEW_HEAD_STAGE.Rows;
    }
    if (width < lines.Folded) {
      return PREVIEW_HEAD_STAGE.Folded;
    }
    return width < lines.Icons ? PREVIEW_HEAD_STAGE.Icons : PREVIEW_HEAD_STAGE.Full;
  });

  /**
   * Which of Wider, Details and Ask are in the ⋯ menu: all three in the single-row Folded stage,
   * none when the tools have their own row, except what that row has no room for. The star always
   * stays in the head (the stylesheet hides it in the Folded stage; ⋯ always has Favorite).
   */
  readonly folds = computed<PreviewHeadFolds>(() => {
    const stage = this.stage();
    const lines = this.widths();
    const width = this.remWidth();
    const all = stage === PREVIEW_HEAD_STAGE.Folded;
    const rows = stage === PREVIEW_HEAD_STAGE.Rows;
    return {
      wider: all || (rows && width < lines.RowsWider),
      details: all || (rows && width < lines.RowsDetails),
      ask: all || (rows && width < lines.RowsAsk),
    };
  });
}
