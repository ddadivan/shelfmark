import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FluidHoverDirective } from '../../../directives/fluid-hover/fluid-hover.directive';
import { HISTORY_HEADING_LEVEL } from '../models/history-heading-level.const';
import type { HistoryHeadingLevel } from '../models/history-heading-level.type';

let nextGroupId = 0;

/**
 * One day of "Recently opened" or Trash: a title ("Today", "Yesterday", ...) above a card that
 * holds `ui-history-row`s, a quiet panel
 * (the `panel` mixin): rows are told apart by room and the gliding hover, not by lines. The title is already translated. The group is named
 * by it and its rows form a list. `headingLevel` is 2 on a page and 3 inside a sheet.
 */
@Component({
  selector: 'ui-history-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FluidHoverDirective],
  host: {
    class: 'ui-history-group',
    '[class.ui-history-group--flat]': 'flat()',
    role: 'group',
    '[attr.aria-labelledby]': 'titleId',
    // `title` is an input: keep the browser from showing it as a native tooltip.
    '[attr.title]': 'null',
  },
  templateUrl: './history-group.component.html',
  styleUrl: './history-group.component.scss',
})
export class HistoryGroupComponent {
  protected readonly HISTORY_HEADING_LEVEL = HISTORY_HEADING_LEVEL;
  protected readonly titleId = `ui-history-group-${nextGroupId++}`;

  /** Already translated day title. */
  readonly title = input.required<string>();
  /** Level of the title heading. Default 2. */
  readonly headingLevel = input<HistoryHeadingLevel>(HISTORY_HEADING_LEVEL.Two);
  /**
   * Shelf flat rows ("Recently opened" page): no panel and no lines between the rows, the title a
   * 12px muted caption, 56 x 40 previews.
   */
  readonly flat = input(false, { transform: booleanAttribute });
}
