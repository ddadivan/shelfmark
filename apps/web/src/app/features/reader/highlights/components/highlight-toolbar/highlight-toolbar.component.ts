import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SELECTION_TOOLBAR_VARIANT, SelectionToolbarComponent } from '@shelfmark/ui';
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

  focus(): void {
    this.toolbar()?.focus();
  }
}
