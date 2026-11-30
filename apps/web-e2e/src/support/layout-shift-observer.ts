import { type Page } from '@playwright/test';

/** One `layout-shift` entry. */
export interface LayoutShift {
  value: number;
  /** False when every node that moved sits inside `ignoreWithin` (see `ShiftObserverOptions`). */
  inPage: boolean;
}

export interface ShiftObserverOptions {
  /** A shift whose moved nodes are all inside this selector is reported with `inPage: false`. */
  ignoreWithin?: string;
  /** Leave out the shifts that follow a user input (a click that opens a menu is expected). */
  ignoreRecentInput?: boolean;
  /** `start` (default): from the start of every document, buffered. `now`: from this moment on. */
  from?: 'start' | 'now';
}

/**
 * Records the layout shifts of the page in `window.__shifts` (read them with `takeLayoutShifts`).
 * The in-page code is a string: this project has no DOM typings.
 */
export async function observeLayoutShifts(
  page: Page,
  options: ShiftObserverOptions = {},
): Promise<void> {
  const { ignoreWithin = '', ignoreRecentInput = false, from = 'start' } = options;
  const script = `(() => {
    window.__shifts = [];
    const ignoreWithin = ${JSON.stringify(ignoreWithin)};
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (${ignoreRecentInput} && entry.hadRecentInput) continue;
        const inPage = !ignoreWithin || entry.sources.some((source) => {
          const node = source.node;
          const element = node instanceof Element ? node : node?.parentElement;
          return !element?.closest(ignoreWithin);
        });
        window.__shifts.push({ value: entry.value, inPage });
      }
    }).observe({ type: 'layout-shift', buffered: ${from === 'start'} });
  })();`;
  if (from === 'start') {
    await page.addInitScript(script);
  } else {
    await page.evaluate(script);
  }
}

/** The shifts recorded since the last call (they are removed). */
export async function takeLayoutShifts(page: Page): Promise<LayoutShift[]> {
  // Layout shifts are reported asynchronously: wait two frames first.
  await page.evaluate(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
  );
  return page.evaluate<LayoutShift[]>('window.__shifts.splice(0)');
}

/** Sum of the shifts recorded since the last call (a layout shift score). */
export async function takeShiftTotal(page: Page): Promise<number> {
  return (await takeLayoutShifts(page)).reduce((sum, shift) => sum + shift.value, 0);
}
