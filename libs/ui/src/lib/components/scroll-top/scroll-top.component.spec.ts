import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../testing/axe';
import { ReducedMotion } from '../../services/motion/reduced-motion.service';
import { ScrollTopComponent } from './scroll-top.component';

@Component({
  imports: [ScrollTopComponent],
  template: `
    <div class="area" tabindex="-1" style="overflow-y: auto; height: 100px">
      <div style="height: 1000px"></div>
      <ui-scroll-top label="Back to top" [threshold]="threshold()" [suppressed]="suppressed()" />
    </div>
  `,
})
class HostComponent {
  readonly threshold = signal(1.5);
  readonly suppressed = signal(false);
}

/** jsdom has no layout: the area's sizes are stubbed. */
function setup(clientHeight = 100) {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  TestBed.tick();
  const host = fixture.nativeElement as HTMLElement;
  const area = host.querySelector<HTMLElement>('.area');
  if (!area) {
    throw new Error('no scroll area');
  }
  Object.defineProperty(area, 'clientHeight', { configurable: true, value: clientHeight });
  const scrollTo = vi.fn();
  area.scrollTo = scrollTo as typeof area.scrollTo;
  return { fixture, host, area, scrollTo };
}

async function scroll(
  fixture: ReturnType<typeof setup>['fixture'],
  area: HTMLElement,
  top: number,
) {
  area.scrollTop = top;
  area.dispatchEvent(new Event('scroll'));
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  fixture.detectChanges();
}

const button = (host: HTMLElement) =>
  host.querySelector<HTMLButtonElement>('.ui-scroll-top__button');

describe('ScrollTopComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  it('stays hidden until the area is scrolled past the threshold', async () => {
    const { fixture, host, area } = setup();
    expect(button(host)).toBeNull();

    await scroll(fixture, area, 140);
    expect(button(host)).toBeNull();

    await scroll(fixture, area, 160);
    expect(button(host)?.getAttribute('aria-label')).toBe('Back to top');
  });

  it('goes away again near the top', async () => {
    const { fixture, host, area } = setup();
    await scroll(fixture, area, 400);
    expect(button(host)).not.toBeNull();

    await scroll(fixture, area, 20);
    TestBed.tick();
    await fixture.whenStable();
    expect(button(host)).toBeNull();
  });

  it('follows the threshold input', async () => {
    const { fixture, host, area } = setup();
    fixture.componentInstance.threshold.set(3);
    await scroll(fixture, area, 200);
    expect(button(host)).toBeNull();
    await scroll(fixture, area, 320);
    expect(button(host)).not.toBeNull();
  });

  it('hides while suppressed', async () => {
    const { fixture, host, area } = setup();
    await scroll(fixture, area, 400);
    fixture.componentInstance.suppressed.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(button(host)).toBeNull();
  });

  it('ignores scrolling of areas that do not hold it', async () => {
    const { fixture, host } = setup();
    const other = document.createElement('div');
    document.body.append(other);
    Object.defineProperty(other, 'clientHeight', { value: 10 });
    other.scrollTop = 500;
    other.dispatchEvent(new Event('scroll'));
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    fixture.detectChanges();
    expect(button(host)).toBeNull();
    other.remove();
  });

  it('scrolls smoothly to the top and keeps focus where it was on a pointer press', async () => {
    const { fixture, host, area, scrollTo } = setup();
    await scroll(fixture, area, 400);
    button(host)?.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(document.activeElement).not.toBe(area);
  });

  it('jumps without motion under reduced motion and moves focus to the area from the keyboard', async () => {
    const { fixture, host, area, scrollTo } = setup();
    TestBed.inject(ReducedMotion).setAppReduced(true);
    await scroll(fixture, area, 400);
    button(host)?.dispatchEvent(new MouseEvent('click', { detail: 0, bubbles: true }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
    expect(document.activeElement).toBe(area);
  });

  it('has no axe violations while shown', async () => {
    const { fixture, host, area } = setup();
    await scroll(fixture, area, 400);
    expect(await axeViolations(host)).toEqual([]);
  });
});
