import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { ICON_SIZE } from '../icon/models/icon-size.const';
import { HIGHLIGHT_CARD_VARIANT } from './models/highlight-card-variant.const';
import type { HighlightCardVariant } from './models/highlight-card-variant.type';

/**
 * One highlight with its note (Reader next: the Notebook's Highlights tab, the Highlights page,
 * Revisit, the shared page). The passage is plain text on the sage mark (`--highlight-bg`); the
 * `note` is a pen and sage text under it (the one green accent); `meta` is the muted line
 * ("Paragraph 5 · Nov 30") with the `actions` slot (a `ui-menu` trigger, the ⋯) at its end; the
 * default slot is for anything below (Revisit's "Open at this place").
 *
 * - `from`: a read-only highlight received from someone ("from Sam", translated by the feature):
 *   a muted label above the passage; no "Add note".
 * - `addNoteLabel`: a quiet "+ Add note" button under a passage without a note; `addNote` emits.
 * - `quoteLabel`: makes the passage a button that emits `selected`; the label is its whole
 *   accessible name, one translatable string built by the feature ("Show in the article:
 *   <passage>"). Without it the passage is plain text.
 * - `active`: the entry is the one in focus in the article (`surface-hover` fill, `aria-current`).
 *
 * All text is plain, rendered by interpolation (never HTML). Every string comes in.
 */
@Component({
  selector: 'ui-highlight-card',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ui-highlight-card',
    '[class.ui-highlight-card--item]': 'variant() === VARIANT.Item',
    '[class.ui-highlight-card--card]': 'variant() === VARIANT.Card',
    '[class.ui-highlight-card--public]': 'variant() === VARIANT.Public',
    '[class.ui-highlight-card--active]': 'active()',
    '[attr.aria-current]': "active() ? 'true' : null",
  },
  templateUrl: './highlight-card.component.html',
  styleUrl: './highlight-card.component.scss',
})
export class HighlightCardComponent {
  protected readonly VARIANT = HIGHLIGHT_CARD_VARIANT;
  protected readonly ICON_SIZE = ICON_SIZE;

  /** The highlighted passage, plain text. */
  readonly text = input.required<string>();
  /** The person's note on it, plain text; nothing shows when empty. */
  readonly note = input<string | null | undefined>(null);
  /** Visually hidden name of the note ("Note"), read before it. */
  readonly noteLabel = input('');
  /** The muted line: "Paragraph 5 · Nov 30". */
  readonly meta = input('');
  /** "from Sam": a read-only highlight received from someone else. */
  readonly from = input<string | null | undefined>(null);
  /** Label of the "+ Add note" button; without it (or with a note, or `from`) there is none. */
  readonly addNoteLabel = input('');
  /** Makes the passage a button with this accessible name; it emits `selected`. */
  readonly quoteLabel = input('');
  /** The entry in focus in the article. */
  readonly active = input(false, { transform: booleanAttribute });
  readonly variant = input<HighlightCardVariant>(HIGHLIGHT_CARD_VARIANT.Item);

  /** The passage button was used (go to it in the article). */
  readonly selected = output<void>();
  /** "+ Add note" was used. */
  readonly addNote = output<void>();
}
