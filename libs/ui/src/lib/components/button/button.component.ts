import { NgTemplateOutlet } from '@angular/common';
import {
  afterEveryRender,
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  isDevMode,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { UI_FOCUS_TARGET } from '../../directives/focus-target/models/ui-focus-target.const';
import type { UiFocusTarget } from '../../directives/focus-target/models/ui-focus-target.interface';
import { IconComponent } from '../icon/icon.component';
import { IconSwapComponent } from '../icon-swap/icon-swap.component';
import type { IconName } from '../icon/models/icon-name.type';
import { RippleDirective } from '../../directives/ripple/ripple.directive';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import { SpinnerComponent } from '../spinner/spinner.component';
import type { IconSize } from '../icon/models/icon-size.type';
import { BUTTON_FAB_ICON_SIZE } from './models/button-fab-icon-size.const';
import { BUTTON_ICON_SIZE } from './models/button-icon-size.const';
import { BUTTON_HIT_AREA } from './models/button-hit-area.const';
import type { ButtonHitArea } from './models/button-hit-area.type';
import type { ButtonHaspopup } from './models/button-haspopup.type';
import type { ButtonPressed } from './models/button-pressed.type';
import type { ButtonSize } from './models/button-size.type';
import type { ButtonType } from './models/button-type.type';
import type { ButtonVariant } from './models/button-variant.type';
import { BUTTON_VARIANT } from './models/button-variant.const';
import { BUTTON_SIZE } from './models/button-size.const';
import { BUTTON_TYPE } from './models/button-type.const';

/**
 * Triggers an action. Wraps a native `<button>`, so keyboard, focus and form behaviour are
 * the browser's; with `href` it wraps an `<a>` instead (same look, `linkClick` output for
 * routing). Content is the label text. `iconOnly` shows just an icon and requires
 * `ariaLabel`; in dev mode a missing one throws. An icon-only button also shows a tooltip with
 * that label (hover and keyboard focus; an explicit `uiTooltip` on the host replaces it).
 *
 * Trigger API: the ARIA inputs land on the inner element, `focus()` / `element` expose it and
 * `UI_FOCUS_TARGET` lets directives on `<ui-button>` (tooltip, menu trigger) reach it.
 * A ripple plays from the touch point on the inner element (`ripple` opts out).
 *
 * `loading` is for an action the user started: the button locks its current width first (so
 * "Save link" to "Saving…" never makes it jump), shows a spinner that grows in while the label
 * makes room, sets `aria-busy="true"` and ignores activation (clicks, Enter, Space). The
 * width is released once the spinner has left. The feature changes the label to the -ing form.
 */
@Component({
  selector: 'ui-button',
  imports: [
    IconComponent,
    IconSwapComponent,
    NgTemplateOutlet,
    RippleDirective,
    SpinnerComponent,
    TooltipDirective,
  ],
  providers: [{ provide: UI_FOCUS_TARGET, useExisting: ButtonComponent }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.ui-button-host--block]': 'block()',
    '[class.ui-button-host--wrap]': 'wrap()',
  },
  templateUrl: './button.component.html',
  styleUrls: ['./button.component.scss', './button-loading.scss', './button-sizes.scss'],
})
export class ButtonComponent implements UiFocusTarget {
  readonly variant = input<ButtonVariant>(BUTTON_VARIANT.Secondary);
  readonly size = input<ButtonSize>(BUTTON_SIZE.Md);
  readonly type = input<ButtonType>(BUTTON_TYPE.Button);
  readonly iconLeft = input<IconName>();
  readonly iconRight = input<IconName>();
  /** Shows only an icon (`iconLeft`, else `iconRight`). Requires `ariaLabel`. */
  readonly iconOnly = input(false, { transform: booleanAttribute });
  /** Accessible name; required for icon-only buttons. */
  readonly ariaLabel = input<string>();
  /**
   * A quiet count next to the label ("Notebook 3": `text-muted`, tabular figures, never a badge).
   * Left out when `null` / empty; `0` shows. Ignored by an icon-only button. It is part of the
   * accessible name: the label text reads "Notebook 3", a button named by `ariaLabel` gets the
   * count appended after a space, and `countLabel` replaces the bare number for assistive tech.
   */
  readonly count = input<number | string | null>(null);
  /**
   * The count as assistive tech reads it ("3 highlights"); the visible number is then hidden from
   * it. It follows the label after a plain space, so it carries its own wording and punctuation
   * (give "3 highlights", or ", 3 highlights" if a pause is wanted).
   */
  readonly countLabel = input('');
  readonly disabled = input(false, { transform: booleanAttribute });
  /**
   * Not available yet, but the button stays focusable and keeps its tooltip (`aria-disabled="true"`,
   * the disabled look, activation blocked). For an action that waits for something the user can do
   * ("Paste a link first"); `disabled` removes the button from the tab order.
   */
  readonly ariaDisabled = input(false, { transform: booleanAttribute });
  /**
   * Busy: spinner, `aria-busy`, width locked, activation blocked. The button stays focusable. The
   * `ai` variant has no spinner: its spark pulses and a soft light sweeps across the button.
   */
  readonly loading = input(false, { transform: booleanAttribute });
  /** Renders an inner `<a href>` instead of a `<button>` (`type` then does not apply). */
  readonly href = input<string>();
  /** With `href`: opens it in a new tab (`target="_blank"`, `rel="noopener noreferrer"`); the feature says so in the label. */
  readonly newTab = input(false, { transform: booleanAttribute });
  /**
   * Touch target of an icon-only button on `pointer: coarse`: `grow` (default) makes the button
   * 44px; `overlay` (for icon-only buttons only, ignored otherwise) keeps the visual size and adds an invisible hit area (a favorite star on a
   * card). The overlay has no ripple (the ripple host clips).
   */
  readonly hitArea = input<ButtonHitArea>(BUTTON_HIT_AREA.Grow);
  /** Icon size in px instead of the one of the button size (navigation controls use 24). */
  readonly iconSize = input<IconSize | undefined>(undefined);
  /** Full-width button: the host and the inner element take 100% of the inline size. */
  readonly block = input(false, { transform: booleanAttribute });
  /**
   * A long label wraps onto more lines and the button grows in height instead of being cut
   * (translations run up to 40% longer); the button never gets wider than its container.
   */
  readonly wrap = input(false, { transform: booleanAttribute });
  /** Floating action button: 3.5rem square with the popover shadow; use with `iconOnly`. */
  readonly fab = input(false, { transform: booleanAttribute });
  /** Press ripple; `[ripple]="false"` opts out. */
  readonly ripple = input(true, { transform: booleanAttribute });
  /** `aria-expanded` of the inner element; unset renders no attribute. */
  readonly ariaExpanded = input<boolean>();
  readonly ariaControls = input<string>();
  /**
   * A disclosure toggle (a section chevron, #556): `aria-expanded` names the state, but the button
   * does not stay pressed while expanded the way a menu trigger does.
   */
  readonly disclosure = input(false, { transform: booleanAttribute });
  readonly ariaHaspopup = input<ButtonHaspopup>();
  readonly ariaDescribedby = input<string>();
  readonly ariaPressed = input<ButtonPressed>();
  /** `tabindex` of the inner element; `-1` keeps a row action out of the tab order. */
  readonly tabIndex = input<number>();

  /**
   * Plain left click on the link (no modifier key). Call `preventDefault()` on the event to
   * route instead of navigating; middle and Cmd/Ctrl-click keep native behaviour.
   */
  readonly linkClick = output<MouseEvent>();

  private readonly control = viewChild<ElementRef<HTMLElement>>('control');
  /** The inner native `<button>` / `<a>`; `undefined` until rendered. */
  readonly element = computed(() => this.control()?.nativeElement);

  /** The AI variants (`ai`, `ai-ghost`) are about the spark; busy is a pulse and a sweep. */
  private readonly aiLook = computed(
    () => this.variant() === BUTTON_VARIANT.Ai || this.variant() === BUTTON_VARIANT.AiGhost,
  );

  /** An AI variant (with a label) shows busy as a pulsing spark and a light sweep. */
  protected readonly aiBusy = computed(() => this.loading() && this.aiLook() && !this.iconOnly());

  protected readonly isLink = computed(() => this.href() !== undefined);
  /** A link without `href` (disabled or busy): no navigation by middle click or context menu. */
  protected readonly inert = computed(() => this.disabled() || this.loading());
  /** The overlay hit area applies to icon-only buttons only. */
  protected readonly hasOverlay = computed(
    () =>
      this.iconOnly() &&
      (this.hitArea() === BUTTON_HIT_AREA.Overlay || this.variant() === BUTTON_VARIANT.Glass),
  );
  protected readonly rippleActive = computed(
    () =>
      this.ripple() &&
      !this.disabled() &&
      !this.ariaDisabled() &&
      !this.loading() &&
      !this.hasOverlay(),
  );
  /** Width (px) the button keeps while it is loading and until the spinner has left. */
  protected readonly lockedWidth = signal<number | undefined>(undefined);
  protected readonly classes = computed(() => {
    const classes = ['ui-button', `ui-button--${this.variant()}`];
    if (this.size() !== BUTTON_SIZE.Md) {
      classes.push(`ui-button--${this.size()}`);
    }
    if (this.iconOnly()) {
      classes.push('ui-button--icon');
    }
    if (this.block()) {
      classes.push('ui-button--block');
    }
    if (this.fab()) {
      classes.push('ui-button--fab');
    }
    if (this.hasOverlay()) {
      classes.push('ui-button--hit-overlay');
    }
    if (this.aiBusy()) {
      classes.push('ui-button--ai-busy');
    }
    if (this.disclosure()) {
      classes.push('ui-button--disclosure');
    }
    return classes.join(' ');
  });

  /** 16px at every size, also the AI spark and the glass button. */
  protected readonly iconSizePx = computed(() => {
    const own = this.iconSize();
    if (own !== undefined) {
      return own;
    }
    if (this.fab()) {
      return BUTTON_FAB_ICON_SIZE;
    }
    return BUTTON_ICON_SIZE[this.size()];
  });
  /**
   * An icon-only button names itself with a tooltip: the text is the accessible name, so the two
   * never drift. A `uiTooltip` set on `<ui-button>` wins (no second tooltip).
   */
  protected readonly autoTooltip = computed(() =>
    this.iconOnly() && !this.explicitTooltip() ? (this.ariaLabel() ?? '') : '',
  );
  /** The count to show: none for icon-only buttons, `null` and the empty string. */
  protected readonly countText = computed(() => {
    const count = this.count();
    return this.iconOnly() || count === null || count === '' ? null : String(count);
  });
  /** `ariaLabel` with the count appended, so naming the button does not drop the count. */
  protected readonly accessibleName = computed(() => {
    const label = this.ariaLabel();
    const count = this.countText();
    if (!label || count === null) {
      return label ?? '';
    }
    return `${label} ${this.countLabel() || count}`;
  });
  protected readonly singleIcon = computed(() => this.iconLeft() ?? this.iconRight());

  private readonly injector = inject(Injector);
  /** Resolved lazily: `TooltipDirective` itself injects this button, so eager `inject` would loop. */
  private readonly explicitTooltip = computed(() =>
    this.injector.get(TooltipDirective, null, { self: true }),
  );
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver((entries) => {
          const entry = entries.at(-1);
          this.measureRestWidth(entry?.borderBoxSize?.[0]?.inlineSize ?? entry?.contentRect.width);
        });
  /** Last width measured while the button was at rest; the width to lock when loading starts. */
  private restWidth: number | undefined;
  private wasLoading = false;

  constructor() {
    // The label changes in the same change detection pass that sets `loading`, before any
    // effect or hook of this component can read the DOM, so the width to lock is recorded
    // beforehand: a ResizeObserver keeps it fresh (also across font loading); without one
    // (no layout engine) it is read after every render that is neither loading nor locked.
    if (this.resizeObserver) {
      const observer = this.resizeObserver;
      effect((onCleanup) => {
        const element = this.element();
        if (element) {
          observer.observe(element);
          onCleanup(() => observer.unobserve(element));
        }
      });
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    } else {
      afterEveryRender({ read: () => this.measureRestWidth(this.element()?.offsetWidth) });
    }
    // Busy: a capture-phase listener on the host stops the click before the inner element and
    // before listeners on `<ui-button>` (`(click)`), so nothing is activated and a submit
    // button does not submit. Capture listeners higher up (the CDK overlay's outside-press)
    // still see the event; `preventDefault()` also stops link navigation.
    const swallowClick = (event: Event): void => {
      if (this.loading() || this.ariaDisabled()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const host = this.hostElement.nativeElement;
    host.addEventListener('click', swallowClick, { capture: true });
    inject(DestroyRef).onDestroy(() =>
      host.removeEventListener('click', swallowClick, { capture: true }),
    );
    effect(() => {
      const loading = this.loading();
      untracked(() => (loading ? this.lockWidth() : this.releaseWidthAfterSpinner()));
    });
    // Developer-error guard, dev mode only: production never throws over a missing label.
    if (isDevMode()) {
      effect(() => {
        if (this.iconOnly() && !this.ariaLabel()) {
          throw new Error('ui-button: iconOnly requires an ariaLabel.');
        }
      });
    }
  }

  /** Focuses the inner native element (not the non-focusable host). */
  focus(options?: FocusOptions): void {
    this.element()?.focus(options);
  }

  private measureRestWidth(width: number | undefined): void {
    if (!this.loading() && this.lockedWidth() === undefined) {
      this.restWidth = width || undefined;
    }
  }

  private lockWidth(): void {
    this.wasLoading = true;
    if (this.restWidth !== undefined) {
      this.lockedWidth.set(this.restWidth);
    }
  }

  /** Releases the locked width when the leaving spinner has finished its animations. */
  private releaseWidthAfterSpinner(): void {
    if (!this.wasLoading) {
      return;
    }
    this.wasLoading = false;
    // The spinner is still in the DOM here; the template removes it (`animate.leave`) next.
    const spinner = this.element()?.querySelector('ui-spinner');
    const release = (): void => {
      if (!this.loading()) {
        this.lockedWidth.set(undefined);
      }
    };
    afterNextRender(
      () => {
        const animations = spinner?.getAnimations?.() ?? [];
        if (animations.length === 0) {
          release();
        } else {
          void Promise.allSettled(animations.map((animation) => animation.finished)).then(release);
        }
      },
      { injector: this.injector },
    );
  }

  protected onLinkClick(event: MouseEvent): void {
    if (this.disabled()) {
      // A disabled link is inert: no navigation and no click for listeners on the host.
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const plain =
      event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
    if (plain) {
      this.linkClick.emit(event);
    }
  }
}
