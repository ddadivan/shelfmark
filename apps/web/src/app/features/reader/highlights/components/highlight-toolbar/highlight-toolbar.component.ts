import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  SELECTION_TOOLBAR_VARIANT,
  SelectionToolbarComponent,
  type SelectionToolbarAnchor,
} from '@shelfmark/ui';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { AiSettingsStore } from '../../../../ai/services/ai-settings.store';
import { HighlightSelectionService } from '../../services/highlight-selection.service';

/**
 * The toolbar that follows a selection in the Reader (Reader next, `Main`): Highlight, Note,
 * Ask (only while Ask is on) and Copy floating over the text, the same buttons as a bar docked at
 * the bottom on a phone (`PhoneSelect`; the native selection callout is left alone). `focus()` puts
 * the keyboard on it (Alt+Shift+H in the Reader).
 */
@Component({
  selector: 'app-highlight-toolbar',
  imports: [TranslocoPipe, SelectionToolbarComponent],
  templateUrl: './highlight-toolbar.component.html',
  styleUrl: './highlight-toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HighlightToolbarComponent {
  protected readonly selection = inject(HighlightSelectionService);
  protected readonly viewport = inject(ViewportService);
  protected readonly ai = inject(AiSettingsStore);
  protected readonly VARIANT = SELECTION_TOOLBAR_VARIANT;
  private readonly toolbar = viewChild(SelectionToolbarComponent);
  /** A fixed 0,0 probe: where the containing block of `position: fixed` really starts. */
  private readonly origin = viewChild<ElementRef<HTMLElement>>('origin');

  private readonly doc = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Where the probe sits now, in viewport px; follows resizes, moves and scrolls. */
  private readonly originAt = signal({ top: 0, left: 0 });

  /**
   * The selection's box for the toolbar.
   * TODO(libs/ui): `ui-selection-toolbar` is `position: fixed`, which a container with
   * `contain: layout` (the split panel's `container-type`) turns into a box of its own. The box is
   * moved by the probe's position until the toolbar handles that itself (libs/ui follow-up).
   */
  protected readonly anchor = computed<SelectionToolbarAnchor | null>(() => {
    const selected = this.selection.selection();
    if (!selected) {
      return null;
    }
    const { top, left } = this.originAt();
    const { width, height } = selected.rect;
    return { top: selected.rect.top - top, left: selected.rect.left - left, width, height };
  });

  constructor() {
    // While there is a selection the probe is measured again when the panel is resized or moved
    // (the window, the split handle, the Notebook opening) or anything scrolls.
    effect((onCleanup) => {
      if (!this.selection.selection()) {
        return;
      }
      const measure = (): void => {
        const probe = this.origin()?.nativeElement.getBoundingClientRect();
        const next = { top: probe?.top ?? 0, left: probe?.left ?? 0 };
        const now = this.originAt();
        if (now.top !== next.top || now.left !== next.left) {
          this.originAt.set(next);
        }
      };
      measure();
      const view = this.doc.defaultView;
      view?.addEventListener('resize', measure);
      this.doc.addEventListener('scroll', measure, { capture: true, passive: true });
      const observer =
        typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
      const container = this.host.closest('app-preview-panel, app-preview-page') ?? this.doc.body;
      observer?.observe(container);
      onCleanup(() => {
        view?.removeEventListener('resize', measure);
        this.doc.removeEventListener('scroll', measure, { capture: true });
        observer?.disconnect();
      });
    });
  }

  focus(): void {
    this.toolbar()?.focus();
  }
}
