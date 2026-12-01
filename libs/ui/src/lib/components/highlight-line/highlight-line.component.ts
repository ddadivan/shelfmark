import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { ICON_SIZE } from '../icon/models/icon-size.const';
import { HIGHLIGHT_LINE_SIZE } from './models/highlight-line-size.const';
import type { HighlightLineSize } from './models/highlight-line-size.type';

/**
 * The highlight line of a card or a row (Reader next, `Cards` board): the sage marker icon, the
 * first highlight as plain text (clamped to two lines on a card, one in a list and on a phone)
 * and the count, shown only when there are two or more. Plain text on purpose, so a card's note
 * stays the one green block. `count` size is the Headlines row: marker and count, no text.
 *
 * The visible parts are `aria-hidden`; `label` (translated by the feature, "3 highlights. First:
 * ...") is the one visually hidden text a screen reader gets. Used inside `ui-card` and
 * `ui-list-item` through their `highlight`, `highlightCount` and `highlightLabel` inputs.
 */
@Component({
  selector: 'ui-highlight-line',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ui-highlight-line',
    '[class.ui-highlight-line--card]': 'size() === SIZE.Card',
    '[class.ui-highlight-line--row]': 'size() === SIZE.Row',
    '[class.ui-highlight-line--count]': 'size() === SIZE.Count',
  },
  templateUrl: './highlight-line.component.html',
  styleUrl: './highlight-line.component.scss',
})
export class HighlightLineComponent {
  protected readonly SIZE = HIGHLIGHT_LINE_SIZE;
  protected readonly ICON_SIZE = ICON_SIZE;
  /** The first highlight, plain text (not shown for the `count` size). */
  readonly text = input('');
  /** How many highlights the link has; the number shows from 2. */
  readonly count = input(0);
  /** Visually hidden text for screen readers. */
  readonly label = input('');
  readonly size = input<HighlightLineSize>(HIGHLIGHT_LINE_SIZE.Card);
}
