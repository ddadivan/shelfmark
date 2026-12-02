import { Directive, ElementRef, computed, inject, input } from '@angular/core';
import { UiResizeDirective } from '@shelfmark/ui';
import { PREVIEW_HEAD_STAGE } from '../models/preview-head-stage.const';
import type { PreviewHeadStage } from '../models/preview-head-stage.type';
import type { PreviewHeadWidths } from '../models/preview-head-widths.interface';
import { PREVIEW_HEAD_WIDTH } from '../models/preview-head-width.const';

/**
 * Says how far the preview head has folded for the width of its host (the preview panel or the
 * pushed page), on the same lines its stylesheet draws with container queries
 * (`PREVIEW_HEAD_WIDTH`). The ⋯ menu offers what the head folded away. The width comes from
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

  /** The stage for the host's current width; `Full` until the first measure. */
  readonly stage = computed<PreviewHeadStage>(() => {
    const size = this.resize.size();
    if (size === undefined) {
      return PREVIEW_HEAD_STAGE.Full;
    }
    const doc = this.host.ownerDocument;
    const rem =
      parseFloat(doc.defaultView?.getComputedStyle(doc.documentElement).fontSize ?? '') || 16;
    const width = size.width / rem;
    const lines = this.widths();
    if (width < lines.Rows) {
      return PREVIEW_HEAD_STAGE.Rows;
    }
    if (width < lines.Folded) {
      return PREVIEW_HEAD_STAGE.Folded;
    }
    return width < lines.Icons ? PREVIEW_HEAD_STAGE.Icons : PREVIEW_HEAD_STAGE.Full;
  });

  /** Wider, Details, the star and Ask are in the ⋯ menu, not in the head. */
  readonly folded = computed(
    () => this.stage() === PREVIEW_HEAD_STAGE.Folded || this.stage() === PREVIEW_HEAD_STAGE.Rows,
  );
}
