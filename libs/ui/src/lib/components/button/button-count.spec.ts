import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../../../testing/axe';
import { compileScss } from '../../../testing/scss';
import { contrastRatio, mixHex } from '../../utils/colour-contrast/colour-contrast';
import { ButtonComponent } from './button.component';
import { BUTTON_VARIANT } from './models/button-variant.const';
import type { ButtonVariant } from './models/button-variant.type';

@Component({
  imports: [ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-button
      [variant]="variant()"
      [count]="count()"
      [countLabel]="countLabel()"
      [iconOnly]="iconOnly()"
      [ariaLabel]="ariaLabel()"
      iconLeft="panel-notebook"
      >Notebook</ui-button
    >
  `,
})
class HostComponent {
  readonly variant = signal<ButtonVariant>(BUTTON_VARIANT.Secondary);
  readonly count = signal<number | string | null>(3);
  readonly countLabel = signal('');
  readonly iconOnly = signal(false);
  readonly ariaLabel = signal<string | undefined>(undefined);
}

async function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const button = () => el.querySelector('button') as HTMLButtonElement;
  const count = () => el.querySelector<HTMLElement>('.ui-button__count');
  const update = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  return { fixture, el, button, count, update, host: fixture.componentInstance };
}

describe('ButtonComponent count', () => {
  it('shows the count after the label, and the label text names the button', async () => {
    const { button, count } = await setup();
    expect(count()?.textContent).toBe('3');
    expect(button().textContent?.replace(/\s+/g, ' ').trim()).toBe('Notebook 3');
    expect(count()?.hasAttribute('aria-hidden')).toBe(false);
  });

  it('shows 0 but leaves null and an empty string out', async () => {
    const { host, count, update } = await setup();
    host.count.set(0);
    await update();
    expect(count()?.textContent).toBe('0');
    host.count.set(null);
    await update();
    expect(count()).toBeNull();
    host.count.set('');
    await update();
    expect(count()).toBeNull();
  });

  it('countLabel replaces the number for assistive tech', async () => {
    const { host, button, count, update } = await setup();
    host.countLabel.set('3 highlights');
    await update();
    expect(count()?.getAttribute('aria-hidden')).toBe('true');
    expect(button().querySelector('.ui-button__count-label')?.textContent).toBe('3 highlights');
  });

  it('keeps the count in an aria-label name', async () => {
    const { host, button, update } = await setup();
    host.ariaLabel.set('Open notebook');
    await update();
    expect(button().getAttribute('aria-label')).toBe('Open notebook 3');
    host.countLabel.set('3 highlights');
    await update();
    expect(button().getAttribute('aria-label')).toBe('Open notebook 3 highlights');
    host.count.set(null);
    await update();
    expect(button().getAttribute('aria-label')).toBe('Open notebook');
  });

  it('an icon-only button ignores the count', async () => {
    const { host, button, count, update } = await setup();
    host.iconOnly.set(true);
    host.ariaLabel.set('Notebook');
    await update();
    expect(count()).toBeNull();
    expect(button().getAttribute('aria-label')).toBe('Notebook');
  });

  it('is muted with tabular figures, softened (not muted) on filled variants', () => {
    const css = compileScss('lib/components/button/button.component.scss');
    expect(css).toMatch(/\.ui-button__count\s*\{[^}]*tabular-nums[^}]*color: var\(--text-muted\)/);
    expect(css).toMatch(/\.ui-button--primary \.ui-button__count\s*\{[^}]*opacity: 0\.72/);
    expect(css).not.toMatch(/\.ui-button--danger \.ui-button__count\s*\{[^}]*opacity/);
  });

  it.each(['light', 'dark'])(
    'the count keeps 4.5:1 on primary (softened to 72%) and danger (full colour) in %s',
    (theme) => {
      const tokens = readFileSync(
        resolve(process.cwd(), `libs/ui/src/styles/tokens/_${theme}.scss`),
        'utf8',
      );
      const token = (name: string): string => {
        const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,6})\\b`).exec(tokens);
        if (!match) {
          throw new Error(`--${name} not found`);
        }
        const hex = match[1];
        return hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
      };
      const primary = token('primary');
      const onPrimary = token('on-primary');
      const danger = token('danger');
      expect(contrastRatio(mixHex(primary, onPrimary, 0.72), primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(onPrimary, danger)).toBeGreaterThanOrEqual(4.5);
      // Why danger is not softened: it would fall below 4.5:1.
      expect(contrastRatio(mixHex(danger, onPrimary, 0.72), danger)).toBeLessThan(4.5);
    },
  );

  it.each([
    BUTTON_VARIANT.Primary,
    BUTTON_VARIANT.Secondary,
    BUTTON_VARIANT.Ghost,
    BUTTON_VARIANT.Danger,
  ])('has no axe violations (%s)', async (variant) => {
    const { host, el, update } = await setup();
    host.variant.set(variant);
    host.countLabel.set('3 highlights');
    await update();
    expect(await axeViolations(el)).toEqual([]);
  });
});
