import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  BUTTON_SIZE,
  BUTTON_VARIANT,
  ButtonComponent,
  ICON_SIZE,
  IconComponent,
} from '@shelfmark/ui';
import { HighlightHint } from '../../services/highlight-hint.service';
import { HighlightsStore } from '../../services/highlights.store';

/**
 * A quiet line above the article text, "Select any text to highlight it or add a note" with a ×,
 * for an article that has no highlights yet. It waits for the list to load (no flash on an
 * article that has some), is remembered per device once closed and never comes back after the
 * first highlight (`HighlightHint`). It leaves by fading and folding its height away, so the text
 * below settles instead of jumping.
 */
@Component({
  selector: 'app-highlight-hint',
  imports: [TranslocoPipe, ButtonComponent, IconComponent],
  templateUrl: './highlight-hint.component.html',
  styleUrl: './highlight-hint.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HighlightHintComponent {
  protected readonly hint = inject(HighlightHint);
  private readonly highlights = inject(HighlightsStore);
  protected readonly BUTTON_SIZE = BUTTON_SIZE;
  protected readonly BUTTON_VARIANT = BUTTON_VARIANT;
  protected readonly ICON_SIZE = ICON_SIZE;

  /** The list of this article is loaded and empty, and the hint was not closed before. */
  protected readonly shown = computed(
    () =>
      !this.hint.dismissed() &&
      this.highlights.linkId() !== null &&
      !this.highlights.loading() &&
      !this.highlights.failed() &&
      this.highlights.count() === 0,
  );
}
