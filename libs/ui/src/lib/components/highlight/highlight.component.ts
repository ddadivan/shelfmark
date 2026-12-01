import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { highlightParts } from './highlight-parts';
import { HIGHLIGHT_VARIANT } from './models/highlight-variant.const';
import type { HighlightVariant } from './models/highlight-variant.type';

/**
 * Shows `text` with the parts that match `query` wrapped in `<mark>`. `query` is a string (split
 * on whitespace into terms) or a list of terms. Matching is case-insensitive and literal; the
 * runs are rendered as text nodes through `@for`, never as HTML.
 *
 * `variant="passage"` is a match inside a person's own highlight (a Reader highlight in search):
 * the whole text sits on the sage and each match is bold and underlined.
 *
 * `<ui-highlight [text]="link.title" [query]="query()" />`
 */
@Component({
  selector: 'ui-highlight',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ui-highlight' },
  templateUrl: './highlight.component.html',
  styleUrl: './highlight.component.scss',
})
export class HighlightComponent {
  protected readonly VARIANT = HIGHLIGHT_VARIANT;
  /** The full text to show. */
  readonly text = input('');
  /** What to mark: one string (whitespace separates terms) or a list of terms. */
  readonly query = input<string | readonly string[]>('');

  /** `search` (default) or `passage`, a match inside a highlight. */
  readonly variant = input<HighlightVariant>(HIGHLIGHT_VARIANT.Search);

  protected readonly parts = computed(() => highlightParts(this.text(), this.query()));
}
