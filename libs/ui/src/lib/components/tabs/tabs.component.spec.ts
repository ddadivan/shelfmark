import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../../../testing/axe';
import { KEYBOARD_KEY } from '../../models/keyboard';
import type { TabItem } from './models/tab-item.interface';
import { TabPanelComponent } from './tab-panel/tab-panel.component';
import { TabsComponent } from './tabs.component';

const ITEMS: readonly TabItem[] = [
  { value: 'highlights', label: 'Highlights', count: 3 },
  { value: 'digest', label: 'Digest' },
  { value: 'ask', label: 'Ask' },
];

@Component({
  imports: [TabsComponent, TabPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-tabs [items]="items()" [(value)]="tab" ariaLabel="Notebook">
      <ui-tab-panel value="highlights">Marks</ui-tab-panel>
      <ui-tab-panel value="digest">Summary</ui-tab-panel>
      <ui-tab-panel value="ask">Questions</ui-tab-panel>
    </ui-tabs>
  `,
})
class HostComponent {
  readonly items = signal<readonly TabItem[]>(ITEMS);
  readonly tab = signal<string | undefined>('highlights');
}

describe('TabsComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const tabs = () => [...el.querySelectorAll<HTMLElement>('[role="tab"]')];
    const panels = () => [...el.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    const press = async (target: HTMLElement, key: string) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, el, tabs, panels, press };
  }

  it('is a named tablist with a tab per item and a count after the label', async () => {
    const { el, tabs } = await setup();
    expect(el.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Notebook');
    expect(tabs().map((t) => t.querySelector('.ui-tabs__label')?.textContent)).toEqual([
      'Highlights',
      'Digest',
      'Ask',
    ]);
    expect(tabs()[0].querySelector('.ui-tabs__count')?.textContent).toBe('3');
    expect(tabs()[1].querySelector('.ui-tabs__count')).toBeNull();
  });

  it('selects the tab of the value and shows only its panel, labelled by the tab', async () => {
    const { tabs, panels } = await setup();
    expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    const shown = panels().filter((p) => !p.hasAttribute('hidden') && !p.hasAttribute('inert'));
    expect(shown).toHaveLength(1);
    expect(shown[0].textContent).toContain('Marks');
    expect(shown[0].getAttribute('aria-labelledby')).toBe(tabs()[0].id);
  });

  it('keeps one tab stop (roving tabindex)', async () => {
    const { tabs } = await setup();
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1]);
  });

  it('moves and selects with the arrow keys, Home and End', async () => {
    const { fixture, tabs, press } = await setup();
    tabs()[0].focus();
    await press(tabs()[0], KEYBOARD_KEY.ArrowRight);
    expect(fixture.componentInstance.tab()).toBe('digest');
    expect(document.activeElement).toBe(tabs()[1]);
    await press(tabs()[1], KEYBOARD_KEY.End);
    expect(fixture.componentInstance.tab()).toBe('ask');
    await press(tabs()[2], KEYBOARD_KEY.ArrowLeft);
    expect(fixture.componentInstance.tab()).toBe('digest');
    await press(tabs()[1], KEYBOARD_KEY.Home);
    expect(fixture.componentInstance.tab()).toBe('highlights');
  });

  it('selects on click and updates the two-way value', async () => {
    const { fixture, tabs, panels } = await setup();
    tabs()[2].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.tab()).toBe('ask');
    const shown = panels().filter((p) => !p.hasAttribute('hidden') && !p.hasAttribute('inert'));
    expect(shown[0].textContent).toContain('Questions');
  });

  it.each([20, 40, 50, 63.99, 64, 90])(
    'draws only the active panel at a container width of %iem, even with a feature display',
    async (width) => {
      const { fixture, el, panels } = await setup();
      const style = document.createElement('style');
      style.textContent = 'ui-tab-panel { display: flex; }';
      document.head.append(style);
      (el.querySelector('ui-tabs') as HTMLElement).style.width = `${width}em`;
      try {
        const visible = () =>
          panels().filter(
            (p) =>
              getComputedStyle(p).display !== 'none' &&
              !p.hasAttribute('hidden') &&
              !p.hasAttribute('inert'),
          );
        expect(visible().map((p) => p.textContent)).toEqual(['Marks']);
        expect(panels().filter((p) => p.hasAttribute('hidden'))).toHaveLength(2);
        expect(panels().filter((p) => p.hasAttribute('inert'))).toHaveLength(2);
        fixture.componentInstance.tab.set('digest');
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(visible().map((p) => p.textContent)).toEqual(['Summary']);
      } finally {
        style.remove();
      }
    },
  );

  it('does not draw an inactive panel that a component-scoped class gives display: flex', async () => {
    @Component({
      imports: [TabsComponent, TabPanelComponent],
      changeDetection: ChangeDetectionStrategy.OnPush,
      styles: '.feature-panel { display: flex; }',
      template: `
        <ui-tabs [items]="items" value="a" ariaLabel="T">
          <ui-tab-panel class="feature-panel" value="a">A</ui-tab-panel>
          <ui-tab-panel class="feature-panel" value="b">B</ui-tab-panel>
        </ui-tabs>
      `,
    })
    class FeatureHost {
      readonly items: readonly TabItem[] = [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ];
    }
    const fixture = TestBed.createComponent(FeatureHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const panels = [...(fixture.nativeElement as HTMLElement).querySelectorAll('ui-tab-panel')];
    expect(panels.map((p) => getComputedStyle(p).display)).toEqual(['flex', 'none']);
  });

  it('has no axe violations', async () => {
    const { el } = await setup();
    expect(await axeViolations(el)).toEqual([]);
  });
});
