import { Combobox, ComboboxPopup, ComboboxWidget } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  computed,
  Component,
  contentChildren,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  output,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { FluidHoverDirective } from '../../directives/fluid-hover/fluid-hover.directive';
import { IconComponent } from '../icon/icon.component';
import { FieldPopup } from '../../services/overlay/field-popup';
import { KEYBOARD_KEY } from '../../models/keyboard';
import { IME_KEY_CODE } from './models/ime-key-code.const';
import { ActiveRowReset } from './active-row-reset';
import { scrollIntoList } from './scroll-into-list';
import { CommandItemComponent } from './command-item/command-item.component';
import type { CommandSection } from './models/command-section.interface';
import type { CommandSelection } from './models/command-selection.interface';
import { ICON_SIZE } from '../icon/models/icon-size.const';

/**
 * A search-and-choose list for a command palette (the search dialog). The text input is an
 * Angular Aria `ngCombobox` (`role="combobox"`, `aria-activedescendant`; DOM focus never leaves
 * it) that is always expanded; the results are an Aria `ngListbox` of `ui-command-item` options,
 * optionally in `ui-command-group`s (`role="group"` named by the heading).
 *
 * Keys: Up and Down move through the options and wrap around, Home and End jump to the first and
 * last, Enter emits `selected`, Ctrl or Cmd with Enter (or a click) emits it with
 * `background: true`. The list does not filter: the feature sets `query`, loads results and
 * renders the items; `busy` marks the results as updating (`aria-busy`).
 *
 * With `popup` the list is a field with a results panel: only the field stays in place (a header
 * search), the rest (results, empty state, footer) is a glass panel in a `UiOverlay` pane under the
 * field, shown while `open` (set by typing or ArrowDown with text, cleared by Esc, a press outside,
 * the field losing focus or choosing). The first Esc closes the panel and keeps the text, the next
 * one clears it. The field keeps the combobox semantics (`aria-expanded`, `aria-controls`,
 * `aria-activedescendant`).
 *
 * Slots: `slot="input-start"` (before the field, for example the Back button of `screen`),
 * `slot="input-lead"` (inside the field right after the search icon, for example a scope chip),
 * `slot="input-end"` (after the input, for example an `Esc` hint), `slot="empty"` (shown
 * in a status region while there are no items), `slot="footer"` (keyboard hints, `kbd` is
 * styled). All texts come in through inputs or projected content.
 *
 * ```html
 * <ui-command-list inputLabel="Search" [(query)]="q" [busy]="loading()" (selected)="open($event)">
 *   <ui-command-group heading="3 links">
 *     <ui-command-item value="a">Signals <span slot="meta">youtube.com</span></ui-command-item>
 *   </ui-command-group>
 * </ui-command-list>
 * ```
 */
@Component({
  selector: 'ui-command-list',
  imports: [
    FluidHoverDirective,
    NgTemplateOutlet,
    IconComponent,
    Combobox,
    ComboboxPopup,
    ComboboxWidget,
    Listbox,
    Option,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'ui-command-list',
    '[class.ui-command-list--popup]': 'popup()',
    '[class.ui-command-list--screen]': 'screen()',
    '(focusin)': 'onFocusin($event)',
    '(focusout)': 'onFocusout($event)',
  },
  templateUrl: './command-list.component.html',
  styleUrls: [
    './command-list.component.scss',
    './command-list-rows.scss',
    './command-list-popup.scss',
    './command-list-screen.scss',
  ],
})
export class CommandListComponent {
  protected readonly ICON_SIZE = ICON_SIZE;
  /** The search text. */
  readonly query = model('');
  /** Accessible name of the search input (required, for example "Search links, folders and tags"). */
  readonly inputLabel = input.required<string>();
  readonly placeholder = input('');
  /** Accessible name of the results list, for example "Search results" (differs from `inputLabel`). */
  readonly listLabel = input.required<string>();
  /** The results are being updated: `aria-busy` on the list. */
  readonly busy = input(false, { transform: booleanAttribute });

  /**
   * A header field with a results panel in an overlay instead of the always-open list of a
   * dialog. Read once; do not change it while the component lives.
   */
  readonly popup = input(false, { transform: booleanAttribute });
  /** Popup mode: the panel is wanted (typing, ArrowDown); it shows only while there is text. */
  readonly open = model(false);
  /**
   * Popup mode, the other way round (Shelf header search): the panel is for the empty field
   * (recent searches, opened by focus or ArrowDown) and hides as soon as there is text, which the
   * feature shows elsewhere (the feed). With text and no panel, Esc clears the field.
   */
  readonly emptyPanel = input(false, { transform: booleanAttribute });
  /**
   * The Shelf full-screen search (a phone or tablet page): a 48px field on `surface-hover` with
   * a hairline, 56px rows with dividers, 12px group headings, no key caps or key hints.
   */
  readonly screen = input(false, { transform: booleanAttribute });

  /** An item was chosen (Enter, click); `background` when Ctrl or Cmd was held. */
  readonly selected = output<CommandSelection>();

  protected readonly noSelection: string[] = [];

  private readonly items = contentChildren(CommandItemComponent, { descendants: true });
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly listbox = viewChild<Listbox<string>>(Listbox);
  private readonly combo = viewChild(Combobox);
  private readonly popupEl = viewChild.required<ElementRef<HTMLElement>>('popupEl');

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The results are on screen: always in a dialog, in popup mode while wanted and there is text. */
  protected readonly shown = computed(
    () =>
      !this.popup() ||
      (this.open() &&
        (this.emptyPanel() ? this.query() === '' && !this.empty() : this.query() !== '')),
  );
  /** Popup mode: the results panel's overlay pane, exactly as wide as the field. */
  private readonly pane = new FieldPopup({
    origin: () => this.host,
    popup: () => this.popupEl().nativeElement,
    isShown: () => this.shown(),
    exactWidth: true,
    // Without `popup` the element stays in this component's own view.
    ownsPopup: () => this.popup(),
  });
  /** The popup element sits in the overlay pane (shown, or still leaving). */
  protected readonly attached = this.pane.attached;

  private syncing = false;

  /** The items in order, grouped by neighbouring items of the same group. */
  protected readonly sections = computed<CommandSection[]>(() => {
    const sections: CommandSection[] = [];
    for (const item of this.items()) {
      const last = sections[sections.length - 1];
      if (last && last.group === item.group) {
        last.items.push(item);
      } else {
        sections.push({ group: item.group, items: [item] });
      }
    }
    return sections;
  });
  protected readonly empty = computed(() => this.items().length === 0);

  constructor() {
    // Popup mode: Aria's `expanded` follows `shown`, also when Aria itself sets it (ArrowDown on
    // an empty field opens it for a moment).
    effect(() => {
      const aria = this.combo();
      const want = this.shown();
      if (aria && this.popup() && aria.expanded() !== want) {
        untracked(() => {
          this.syncing = true;
          aria.expanded.set(want);
          this.syncing = false;
        });
      }
    });
    effect(() => {
      const shown = this.popup() && this.shown();
      untracked(() => (shown ? this.pane.show() : this.pane.hide()));
    });
    // The first Esc closes the panel, the next one clears the text. Captured on the input itself,
    // before the Aria combobox (which would collapse and clear in its own way) and before a
    // surrounding handler sees it.
    const onEscape = (event: KeyboardEvent): void => this.onEscape(event);
    afterNextRender(() => {
      this.field().nativeElement.addEventListener('keydown', onEscape, true);
    });
    inject(DestroyRef).onDestroy(() => {
      this.field().nativeElement.removeEventListener('keydown', onEscape, true);
    });
    // The active option must always be a row that exists and is enabled: after the items or the
    // query change, a missing or disabled active row is replaced by the first enabled one, and
    // `ActiveRowReset` says when it goes back to the top.
    const reset = new ActiveRowReset(this.query());
    afterRenderEffect(() => {
      const listbox = this.listbox();
      const items = this.items();
      const query = this.query();
      // Read the flags here so a row that becomes disabled re-runs the effect.
      items.forEach((item) => item.disabled());
      const resetToTop = reset.next(query, items.map((item) => item.id).join('|'));
      if (!listbox) {
        return;
      }
      untracked(() => {
        const first = items.findIndex((item) => !item.disabled());
        const active = items.find((item) => item.id === listbox.activeDescendant());
        if (first >= 0 && (resetToTop || !active || active.disabled())) {
          // Aria sorts new options into its collection in a microtask.
          queueMicrotask(() => listbox.gotoIndex(first));
        }
      });
    });
    // Keep the option under the arrow keys in view by scrolling the list itself (not the page or
    // the dialog around it); DOM focus stays in the input.
    afterRenderEffect(() => {
      const listbox = this.listbox();
      const id = this.liveActive(listbox?.activeDescendant());
      const option = id ? listbox?.element.querySelector<HTMLElement>(`[id="${id}"]`) : null;
      if (listbox && option) {
        untracked(() => scrollIntoList(listbox.element, option));
      }
    });
  }

  /** Focuses the search input. */
  focus(options?: FocusOptions): void {
    this.field().nativeElement.focus(options);
  }

  /** Text typed in the field (from the Aria `value` model). */
  protected onValue(text: string): void {
    this.query.set(text);
    if (this.popup() && (text !== '' || this.emptyPanel())) {
      this.open.set(true);
    }
  }

  protected onExpandedChange(expanded: boolean): void {
    if (!this.popup() || this.syncing) {
      return;
    }
    // ArrowDown opens it, but only with something to show: text, or the empty field's panel.
    this.open.set(expanded && (this.emptyPanel() || this.query() !== ''));
  }

  /** `emptyPanel`: focus in the empty field opens its panel. */
  protected onFocusin(event: FocusEvent): void {
    if (this.popup() && this.emptyPanel() && event.target === this.field().nativeElement) {
      this.open.set(true);
    }
  }

  private onEscape(event: KeyboardEvent): void {
    if (!this.popup() || event.key !== KEYBOARD_KEY.Escape) {
      return;
    }
    if (this.shown()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.open.set(false);
      // Close Aria's popup in the same step: the panel must not wait for the next effect flush
      // (a slow runner flushes late) and nothing between the key and that flush may reopen it.
      this.collapseAria();
    } else if (this.query() !== '') {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.query.set('');
    }
  }

  /** Focus leaving the field and the panel closes the panel; the text stays. */
  protected onFocusout(event: FocusEvent): void {
    if (!this.popup()) {
      return;
    }
    const next = event.relatedTarget;
    if (
      next instanceof Node &&
      (this.host.contains(next) || this.popupEl().nativeElement.contains(next))
    ) {
      return;
    }
    // A window or tab switch has no related target while the document is not focused.
    if (next === null && !this.document.hasFocus()) {
      return;
    }
    this.open.set(false);
  }

  /** The panel keeps focus in the input: a press on an option or the scrollbar must not move it. */
  protected onPopupMousedown(event: MouseEvent): void {
    if (this.popup()) {
      event.preventDefault();
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    // keyCode 229 is the Enter that confirms an IME composition (some browsers send it without
    // `isComposing`).
    if (event.key !== KEYBOARD_KEY.Enter || event.isComposing || event.keyCode === IME_KEY_CODE) {
      return;
    }
    // The Aria combobox relays a plain Enter to the listbox, which toggles its own selection
    // (reset in `onListValue`); the choice itself is emitted here, with the modifier.
    const item = this.activeItem();
    if (item) {
      event.preventDefault();
      this.choose(item, event.ctrlKey || event.metaKey);
    }
  }

  /** Aria's own selection state is not used; it is reset so the same row can be chosen again. */
  protected onListValue(selected: readonly string[]): void {
    // The reset emits `valueChange` again, with the empty selection: handling that one would
    // reset again, endlessly (a stack overflow when a result is chosen). Nothing to reset then.
    if (selected.length === 0) {
      return;
    }
    this.listbox()?.value.set(this.noSelection);
  }

  protected onOptionClick(item: CommandItemComponent, event: MouseEvent): void {
    if (!item.disabled()) {
      this.choose(item, event.ctrlKey || event.metaKey);
    }
  }

  /** A press in the list must not move focus out of the input. */
  protected onListMousedown(event: MouseEvent): void {
    event.preventDefault();
  }

  /** The active id only while its row exists (Aria clears it a moment after a row is removed). */
  protected liveActive(id: string | undefined): string | undefined {
    return id && this.items().some((item) => item.id === id) ? id : undefined;
  }

  private activeItem(): CommandItemComponent | undefined {
    const id = this.listbox()?.activeDescendant();
    return id ? this.items().find((item) => item.id === id && !item.disabled()) : undefined;
  }

  private choose(item: CommandItemComponent, background: boolean): void {
    this.selected.emit({ value: item.value(), background });
    if (!background) {
      this.open.set(false);
    }
  }

  /** Collapses the Aria combobox without our own `expandedChange` handler reading it as a user action. */
  private collapseAria(): void {
    const aria = this.combo();
    if (aria?.expanded()) {
      this.syncing = true;
      aria.expanded.set(false);
      this.syncing = false;
    }
  }
}
