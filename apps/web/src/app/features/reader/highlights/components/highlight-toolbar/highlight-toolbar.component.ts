import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  SELECTION_TOOLBAR_VARIANT,
  SelectionToolbarComponent,
  type SelectionToolbarAnchor,
} from '@shelfmark/ui';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { HighlightSelectionService } from '../../services/highlight-selection.service';

/**
 * The toolbar that follows a selection in the Reader (Reader next, `Main`): Highlight, Note and
 * Copy floating over the text, the same four buttons as a bar docked at the bottom on a phone
 * (`PhoneSelect`; the native selection callout is left alone). Ask joins when the article Ask
 * exists. `focus()` puts the keyboard on it (Alt+Shift+H in the Reader).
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
  protected readonly VARIANT = SELECTION_TOOLBAR_VARIANT;
  private readonly toolbar = viewChild(SelectionToolbarComponent);
  /** A fixed 0,0 probe: where the containing block of `position: fixed` really starts. */
  private readonly origin = viewChild<ElementRef<HTMLElement>>('origin');

  /**
   * The selection's box for the toolbar. A container with `contain: layout` (the split panel's
   * `container-type`) becomes the containing block of fixed elements, so the viewport box is
   * moved by the probe's own position.
   */
  protected readonly anchor = computed<SelectionToolbarAnchor | null>(() => {
    const selected = this.selection.selection();
    if (!selected) {
      return null;
    }
    const probe = this.origin()?.nativeElement.getBoundingClientRect();
    const { top, left, width, height } = selected.rect;
    return { top: top - (probe?.top ?? 0), left: left - (probe?.left ?? 0), width, height };
  });

  focus(): void {
    this.toolbar()?.focus();
  }
}
