import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  numberAttribute,
  signal,
} from '@angular/core';
import { scrollParent } from '../../directives/in-view/in-view-observer';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import { OVERLAY_SIDE } from '../../services/overlay/models/overlay-side.const';
import { ReducedMotion } from '../../services/motion/reduced-motion.service';
import { IconComponent } from '../icon/icon.component';

/**
 * A round "back to top" button for long lists. Put it as the last child of the list's content:
 * it sticks to the bottom end corner of the nearest scrolling ancestor (the page itself when none
 * scrolls) and shows once that area has scrolled past `threshold` of its own height. A press
 * scrolls the area back to the top (instantly under reduced motion); from the keyboard, focus
 * moves to the area when it is focusable, since the button itself goes away.
 *
 * Offsets come from the CSS hooks `--ui-scroll-top-bottom` (default `space-6`) and
 * `--ui-scroll-top-end` (default 0): a shell with a floating tab bar raises it above the bar.
 * `label` names the action ("Back to top") and is also its tooltip.
 */
@Component({
  selector: 'ui-scroll-top',
  imports: [IconComponent, TooltipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ui-scroll-top' },
  templateUrl: './scroll-top.component.html',
  styleUrl: './scroll-top.component.scss',
})
export class ScrollTopComponent {
  protected readonly OVERLAY_SIDE = OVERLAY_SIDE;

  /** Accessible name and tooltip, for example "Back to top". */
  readonly label = input.required<string>();
  /** How far, in heights of the scrolling area, the list must be scrolled before the button shows. */
  readonly threshold = input(1.5, { transform: numberAttribute });
  /** Hides the button while something else owns the bottom of the list (a selection bar). */
  readonly suppressed = input(false, { transform: booleanAttribute });

  private readonly host: HTMLElement = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly motion = inject(ReducedMotion);
  private scroller: Element | null = null;
  private frame = 0;

  private readonly past = signal(false);
  /** The button is on screen. */
  protected readonly shown = computed(() => this.past() && !this.suppressed());

  constructor() {
    const view = this.document.defaultView;
    // Scroll events do not bubble, but they reach a capturing listener on the document; any area
    // that holds this host counts, so the button follows a layout that moves the scrolling from
    // the list to the page (the mobile shell) without looking it up again.
    const onScroll = (event: Event): void => {
      const target = event.target === this.document ? this.document.scrollingElement : event.target;
      if (!(target instanceof Element) || !target.contains(this.host)) {
        return;
      }
      this.scroller = target;
      if (!this.frame) {
        this.frame = view?.requestAnimationFrame(() => this.measure()) ?? 0;
      }
    };
    this.document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('scroll', onScroll, { capture: true });
      if (this.frame) {
        view?.cancelAnimationFrame(this.frame);
      }
    });
    afterNextRender(() => {
      this.scroller = scrollParent(this.host) ?? this.document.scrollingElement;
      this.measure();
    });
  }

  protected toTop(event: MouseEvent): void {
    const area = this.scroller;
    if (!area) {
      return;
    }
    area.scrollTo({ top: 0, behavior: this.motion.reduced() ? 'auto' : 'smooth' });
    // A keyboard press (no pointer, `detail` 0) would leave focus on a button that disappears.
    if (event.detail === 0 && area instanceof HTMLElement && area.hasAttribute('tabindex')) {
      area.focus({ preventScroll: true });
    }
  }

  private measure(): void {
    this.frame = 0;
    const area = this.scroller;
    if (area) {
      this.past.set(area.scrollTop > Math.max(0, this.threshold()) * area.clientHeight);
    }
  }
}
