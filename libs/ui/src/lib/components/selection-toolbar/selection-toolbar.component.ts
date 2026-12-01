import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Toolbar, ToolbarWidget } from '@angular/aria/toolbar';
import { KEYBOARD_KEY } from '../../models/keyboard';
import { OVERLAY_LAYER } from '../../services/overlay/models/overlay-layer.const';
import { setOverlayLayer } from '../../services/overlay/overlay-layer';
import { raiseOverlayLayers } from '../../services/overlay/overlay-stacking';
import { IconComponent } from '../icon/icon.component';
import { ICON_SIZE } from '../icon/models/icon-size.const';
import type { SelectionToolbarAnchor } from './models/selection-toolbar-anchor.interface';
import type { SelectionToolbarPlacement } from './models/selection-toolbar-placement.interface';
import { SELECTION_TOOLBAR_VARIANT } from './models/selection-toolbar-variant.const';
import type { SelectionToolbarVariant } from './models/selection-toolbar-variant.type';
import { placeSelectionToolbar } from './selection-toolbar-placement';

/** A first guess of the toolbar's size until it is measured. */
const FALLBACK_SIZE = { width: 288, height: 44 } as const;

/**
 * The toolbar that follows a text selection in the Reader (Reader next, `Main` and `PhoneSelect`
 * boards): Highlight, Note, Ask and Copy. The host is shown only while the feature renders it
 * (`@if (selection)`); it plays the pop-in (a fade under reduced motion).
 *
 * - `floating` (desktop): fixed over the selection's box (`anchor`, viewport px, the selection
 *   range's `getBoundingClientRect()`), centred above it, below it when there is no room, kept
 *   inside the viewport. Highlight, Note and Ask show icon and word, Copy is an icon.
 * - `bar` (phone): docked at the bottom edge above the keyboard and the safe area, four equal
 *   labelled buttons. The native selection callout is the feature's to leave alone.
 *
 * Angular Aria `ngToolbar`: `role="toolbar"` named by `ariaLabel`, one tab stop, Left / Right
 * (and Home / End) move between the buttons, Enter and Space press. Esc emits `dismissed`. Pressing
 * a button never takes focus or the selection from the text (`pointerdown` / `mousedown` are
 * default-prevented), so the feature still reads the selection in its handler. A keyboard user in
 * the text reaches the toolbar through `focus()` (the feature binds a shortcut).
 *
 * The host is a manual popover shown on render, so it lives in the top layer: it is placed against
 * the viewport whatever its ancestors do (`container-type`, `transform`, `contain` and `filter` make
 * an ancestor the containing block of a `fixed` element, which would shift `anchor`). Without the
 * Popover API, or when showing fails, it falls back to `position: fixed`. It is the `float` overlay
 * layer, the lowest: toasts, tooltips, menus and dialogs shown before or after it stay above it.
 *
 * `askLabel` empty leaves Ask out (AI off). All labels come in, already translated. The outputs
 * carry nothing: the feature reads its own selection.
 */
@Component({
  selector: 'ui-selection-toolbar',
  imports: [IconComponent, Toolbar, ToolbarWidget],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ui-selection-toolbar',
    '[class.ui-selection-toolbar--floating]': 'variant() === VARIANT.Floating',
    '[class.ui-selection-toolbar--bar]': 'variant() === VARIANT.Bar',
    '[class.ui-selection-toolbar--below]': 'placement()?.below === true',
    '[style.left.px]': 'placement()?.left ?? null',
    '[style.top.px]': 'placement()?.top ?? null',
    '[attr.data-placed]': 'placement() ? "" : null',
    '(keydown)': 'onKeydown($event)',
    '(pointerdown)': 'keepSelection($event)',
    '(mousedown)': 'keepSelection($event)',
  },
  templateUrl: './selection-toolbar.component.html',
  styleUrl: './selection-toolbar.component.scss',
})
export class SelectionToolbarComponent {
  protected readonly VARIANT = SELECTION_TOOLBAR_VARIANT;
  protected readonly ICON_SIZE = ICON_SIZE;

  readonly variant = input<SelectionToolbarVariant>(SELECTION_TOOLBAR_VARIANT.Floating);
  /** The selection's box in viewport px; needed by `floating`, ignored by `bar`. */
  readonly anchor = input<SelectionToolbarAnchor | null>(null);
  /** Accessible name of the toolbar ("Selection"). */
  readonly ariaLabel = input.required<string>();
  readonly highlightLabel = input.required<string>();
  readonly noteLabel = input.required<string>();
  /** "Ask"; empty leaves the button out. */
  readonly askLabel = input('');
  readonly copyLabel = input.required<string>();

  /** Highlight the selection. */
  readonly highlightRequested = output<void>();
  /** Highlight the selection and open a note on it. */
  readonly noteRequested = output<void>();
  /** Ask about the selection. */
  readonly askRequested = output<void>();
  /** Copy the selected text. */
  readonly copyRequested = output<void>();
  /** Esc was pressed inside the toolbar. */
  readonly dismissed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly box = viewChild<ElementRef<HTMLElement>>('box');
  private readonly size = signal<{ width: number; height: number }>({ ...FALLBACK_SIZE });

  /** The floating placement, or `null` for the bar or without an anchor. */
  protected readonly placement = computed<SelectionToolbarPlacement | null>(() => {
    const anchor = this.anchor();
    if (this.variant() !== SELECTION_TOOLBAR_VARIANT.Floating || !anchor) {
      return null;
    }
    return placeSelectionToolbar(anchor, this.size(), {
      width: this.host.ownerDocument.documentElement.clientWidth,
      height: this.host.ownerDocument.documentElement.clientHeight,
    });
  });

  constructor() {
    setOverlayLayer(this.host, OVERLAY_LAYER.Float);
    if (this.supportsPopover()) {
      this.host.setAttribute('popover', 'manual');
      afterNextRender(() => this.showInTopLayer());
    }
    effect((onCleanup) => {
      const element = this.box()?.nativeElement;
      if (!element || typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => {
        const { width, height } = element.getBoundingClientRect();
        if (width > 0 && height > 0) {
          this.size.set({ width, height });
        }
      });
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  /** An unshown `popover` element is `display: none`, so the attribute is set only with the API. */
  private supportsPopover(): boolean {
    return typeof this.host.showPopover === 'function';
  }

  /**
   * Shows the host in the top layer, below the toast, menu and dialog layers (they are re-raised
   * after it: a popover shown later paints on top). Any failure drops the `popover` attribute, so
   * the host is a plain `position: fixed` element again instead of staying `display: none`.
   */
  private showInTopLayer(): void {
    try {
      this.host.showPopover();
      raiseOverlayLayers(this.host);
    } catch {
      this.host.removeAttribute('popover');
    }
  }

  /** Moves focus to the first button (a keyboard shortcut of the feature). */
  focus(): void {
    this.host.querySelector<HTMLElement>('button')?.focus();
  }

  protected keepSelection(event: Event): void {
    event.preventDefault();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === KEYBOARD_KEY.Escape) {
      event.preventDefault();
      event.stopPropagation();
      this.dismissed.emit();
    }
  }
}
