import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../testing/axe';
import { KEYBOARD_KEY } from '../../models/keyboard';
import { OVERLAY_LAYER } from '../../services/overlay/models/overlay-layer.const';
import { overlayLayerClass } from '../../services/overlay/overlay-layer';
import type { SelectionToolbarAnchor } from './models/selection-toolbar-anchor.interface';
import { SELECTION_TOOLBAR_VARIANT } from './models/selection-toolbar-variant.const';
import type { SelectionToolbarVariant } from './models/selection-toolbar-variant.type';
import { SelectionToolbarComponent } from './selection-toolbar.component';

@Component({
  imports: [SelectionToolbarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-selection-toolbar
      [variant]="variant()"
      [anchor]="anchor()"
      ariaLabel="Selection"
      highlightLabel="Highlight"
      noteLabel="Note"
      [askLabel]="askLabel()"
      copyLabel="Copy"
      (highlightRequested)="events.push('highlight')"
      (noteRequested)="events.push('note')"
      (askRequested)="events.push('ask')"
      (copyRequested)="events.push('copy')"
      (dismissed)="events.push('dismissed')"
    />
  `,
})
class HostComponent {
  readonly variant = signal<SelectionToolbarVariant>(SELECTION_TOOLBAR_VARIANT.Floating);
  readonly anchor = signal<SelectionToolbarAnchor | null>({
    left: 300,
    top: 200,
    width: 120,
    height: 20,
  });
  readonly askLabel = signal('Ask');
  readonly events: string[] = [];
  readonly toolbar = viewChild.required(SelectionToolbarComponent);
}

describe('SelectionToolbarComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const buttons = () => [...el.querySelectorAll<HTMLButtonElement>('button')];
    const press = async (target: Element, key: string) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      fixture.detectChanges();
      await fixture.whenStable();
    };
    return { fixture, el, buttons, press, host: fixture.componentInstance };
  }

  it('is a named toolbar with Highlight, Note, Ask and Copy', async () => {
    const { el, buttons } = await setup();
    expect(el.querySelector('[role="toolbar"]')?.getAttribute('aria-label')).toBe('Selection');
    expect(buttons().map((b) => b.dataset['action'])).toEqual(['highlight', 'note', 'ask', 'copy']);
    expect(buttons()[3].getAttribute('aria-label')).toBe('Copy');
  });

  it('leaves Ask out without a label', async () => {
    const { fixture, buttons, host } = await setup();
    host.askLabel.set('');
    fixture.detectChanges();
    expect(buttons().map((b) => b.dataset['action'])).toEqual(['highlight', 'note', 'copy']);
  });

  it('emits one output per button', async () => {
    const { buttons, host } = await setup();
    for (const button of buttons()) {
      button.click();
    }
    expect(host.events).toEqual(['highlight', 'note', 'ask', 'copy']);
  });

  it('keeps one tab stop and moves with the arrow keys and Home / End', async () => {
    const { buttons, press } = await setup();
    expect(buttons().map((b) => b.tabIndex)).toEqual([0, -1, -1, -1]);
    buttons()[0].focus();
    await press(buttons()[0], KEYBOARD_KEY.ArrowRight);
    expect(document.activeElement).toBe(buttons()[1]);
    await press(buttons()[1], KEYBOARD_KEY.End);
    expect(document.activeElement).toBe(buttons()[3]);
    await press(buttons()[3], KEYBOARD_KEY.Home);
    expect(document.activeElement).toBe(buttons()[0]);
  });

  it('emits dismissed on Escape', async () => {
    const { buttons, press, host } = await setup();
    buttons()[0].focus();
    await press(buttons()[0], KEYBOARD_KEY.Escape);
    expect(host.events).toEqual(['dismissed']);
  });

  it('focuses its first button on focus()', async () => {
    const { buttons, host } = await setup();
    host.toolbar().focus();
    expect(document.activeElement).toBe(buttons()[0]);
  });

  it('does not take the selection: pointer and mouse downs are default-prevented', async () => {
    const { buttons } = await setup();
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    buttons()[0].dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    const pointer = new Event('pointerdown', { bubbles: true, cancelable: true });
    buttons()[1].dispatchEvent(pointer);
    expect(pointer.defaultPrevented).toBe(true);
  });

  it('floating: is placed over the anchor; bar: docked without a placement', async () => {
    const { fixture, el, host } = await setup();
    const toolbar = el.querySelector<HTMLElement>('ui-selection-toolbar');
    expect(toolbar?.classList.contains('ui-selection-toolbar--floating')).toBe(true);
    expect(toolbar?.hasAttribute('data-placed')).toBe(true);
    expect(toolbar?.style.left).not.toBe('');
    host.variant.set(SELECTION_TOOLBAR_VARIANT.Bar);
    fixture.detectChanges();
    expect(toolbar?.classList.contains('ui-selection-toolbar--bar')).toBe(true);
    expect(toolbar?.hasAttribute('data-placed')).toBe(false);
    expect(toolbar?.style.left).toBe('');
  });

  describe('top layer', () => {
    type Proto = { showPopover?: () => void };
    const proto = HTMLElement.prototype as unknown as Proto;
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'showPopover');

    afterEach(() => {
      if (original) {
        Object.defineProperty(HTMLElement.prototype, 'showPopover', original);
      } else {
        delete proto.showPopover;
      }
    });

    it('is a manual popover shown in the top layer, on the float overlay layer', async () => {
      const show = vi.fn();
      proto.showPopover = show;
      const { el } = await setup();
      const toolbar = el.querySelector<HTMLElement>('ui-selection-toolbar');
      expect(toolbar?.getAttribute('popover')).toBe('manual');
      expect(toolbar?.classList.contains(overlayLayerClass(OVERLAY_LAYER.Float))).toBe(true);
      expect(toolbar?.classList.contains('ui-selection-toolbar')).toBe(true);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('re-raises the higher layers after it is shown, so toasts and dialogs stay above', async () => {
      const order: string[] = [];
      proto.showPopover = () => order.push('toolbar');
      const dialog = document.createElement('div') as HTMLElement & {
        showPopover(): void;
        hidePopover(): void;
      };
      dialog.setAttribute('popover', 'manual');
      dialog.classList.add(overlayLayerClass(OVERLAY_LAYER.Dialog));
      vi.spyOn(dialog, 'matches').mockReturnValue(true);
      dialog.hidePopover = () => order.push('hide dialog');
      dialog.showPopover = () => order.push('show dialog');
      document.body.appendChild(dialog);
      try {
        await setup();
        expect(order).toEqual(['toolbar', 'hide dialog', 'show dialog']);
      } finally {
        dialog.remove();
      }
    });

    it('without showPopover (stubbed away): no popover attribute, still placed', async () => {
      Object.defineProperty(HTMLElement.prototype, 'showPopover', {
        value: undefined,
        configurable: true,
        writable: true,
      });
      const { el } = await setup();
      const toolbar = el.querySelector('ui-selection-toolbar');
      expect(toolbar?.hasAttribute('popover')).toBe(false);
      expect(toolbar?.hasAttribute('data-placed')).toBe(true);
    });

    it('when showPopover throws: the popover attribute is removed (fixed fallback applies)', async () => {
      proto.showPopover = () => {
        throw new Error('InvalidStateError');
      };
      const { el } = await setup();
      const toolbar = el.querySelector('ui-selection-toolbar');
      expect(toolbar?.hasAttribute('popover')).toBe(false);
      expect(toolbar?.hasAttribute('data-placed')).toBe(true);
    });
  });

  it('floating without an anchor is not placed', async () => {
    const { fixture, el, host } = await setup();
    host.anchor.set(null);
    fixture.detectChanges();
    expect(el.querySelector('ui-selection-toolbar')?.hasAttribute('data-placed')).toBe(false);
  });

  it.each(Object.values(SELECTION_TOOLBAR_VARIANT))(
    'has no axe violations (%s)',
    async (variant) => {
      const { fixture, el, host } = await setup();
      host.variant.set(variant);
      fixture.detectChanges();
      expect(await axeViolations(el)).toEqual([]);
    },
  );
});
