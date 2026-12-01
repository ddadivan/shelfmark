import { type BrowserContext, type Page } from '@playwright/test';
import { seedAi } from './support/ai';
import { holdAppBundle, holdMockData, seedSessionHint } from './support/load-phases';
import { demoUser, seedSession } from './support/mock-session';
import { silenceReminders } from './support/reminders';
import { settled } from './support/settled';
import { edgeWidths, tableRows } from './support/skeleton-heights-table';
import { expect, test } from './support/test';

/**
 * Drift guard for the per-width tables of `apps/web/src/_skeleton-heights.scss` (read by the boot
 * overlay and the in-app skeletons): the real pages wrap their text at some widths, and each row of
 * a table is a width where that changes. For every row the window is set to the row's first width
 * and to the width before it, and the sections' heights (the cards', on Revisit) are compared in
 * three tabs that stay open: the boot overlay (the app's scripts held), the in-app skeleton (the
 * mock APIs held) and the loaded page. Resizing a tab re-runs its CSS, so a case costs a few
 * milliseconds, not a reload. The tables were measured on the mock demo in English with a mouse and
 * with a touch screen (see the file's header); a change to a settings page or its copy means
 * measuring again and this test says where.
 */

const HEIGHT_TOLERANCE_PX = 1;
const LOAD_MS = 30_000;
const RESIZE_HEIGHT = 900;

interface PageCase {
  /** The settings page. */
  page: string;
  /** The table of the page (and `<table>-coarse` with a touch screen, when it has one). */
  table: string;
  /** How many sections to compare. */
  sections: number;
  /** Sections whose height is data, not layout (the account kind, the account's rules). */
  skip?: readonly number[];
  /**
   * Sections left out on a touch screen from 64em: the "Browser extension" row of Library's second
   * section is not offered to a mobile browser, which the touch project emulates (`isMobile`); the
   * table was measured on a desktop browser with a touch screen, which shows it.
   */
  skipTouchDesktop?: readonly number[];
  /** The AI tables are a real account with AI on; the others the demo. */
  ai?: boolean;
}

/** 64em: from here the app shows the sidebar (`ViewportService.desktop`). */
const DESKTOP_MIN_WIDTH_PX = 1024;

const PAGES: PageCase[] = [
  // Library's third section lists the account's rules: the demo has none.
  { page: 'library', table: 'library', sections: 5, skipTouchDesktop: [1] },
  // Account's third section (the connected accounts) depends on the account kind.
  { page: 'account', table: 'account', sections: 4, skip: [2] },
  { page: 'appearance', table: 'appearance', sections: 3 },
  { page: 'notifications', table: 'notifications', sections: 4 },
  { page: 'ai', table: 'ai', sections: 5, ai: true },
];

/** Section selectors of the three tabs. */
const SECTIONS = {
  boot: '[data-app-skeleton] .boot__s-section',
  app: 'main ui-settings-section, main .ai-settings__sk-section, main .notifications__sk',
} as const;

/** Heights of the first `count` visible matches (in-page code is a string: no DOM typings here). */
function heightsScript(selector: string, count: number): string {
  return `Array.from(document.querySelectorAll(${JSON.stringify(selector)}))
    .filter((el) => { const box = el.getBoundingClientRect(); return box.width > 0 && box.height > 0; })
    .slice(0, ${count})
    .map((el) => el.getBoundingClientRect().height)`;
}

/**
 * Reads the heights of a resized tab. The boot overlay is plain CSS, so it answers at once; the page
 * and the skeleton follow the width through a signal (the shell's mobile or desktop layout) that takes
 * a few frames, on a busy machine more, to reach the DOM: with `expected` (the overlay's heights) the
 * reading is repeated, 50 ms apart, until it agrees with them (or 1.5 s are over: a real drift is
 * reported, and costs only that wait). An empty reading, a tab still laying out, is repeated too.
 */
async function heightsAt(
  page: Page,
  selector: string,
  count: number,
  expected?: readonly number[],
  skip: readonly number[] = [],
): Promise<number[]> {
  await page.evaluate(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
  );
  let heights = await page.evaluate<number[]>(heightsScript(selector, count));
  const agrees = (): boolean =>
    heights.length > 0 &&
    (!expected ||
      expected.every(
        (height, index) =>
          skip.includes(index) || Math.abs((heights[index] ?? -1) - height) <= HEIGHT_TOLERANCE_PX,
      ));
  for (let attempt = 0; attempt < 30 && !agrees(); attempt++) {
    await page.waitForTimeout(50);
    heights = await page.evaluate<number[]>(heightsScript(selector, count));
  }
  return heights;
}

async function resizeAll(pages: readonly Page[], width: number): Promise<void> {
  await Promise.all(pages.map((tab) => tab.setViewportSize({ width, height: RESIZE_HEIGHT })));
}

/** The three tabs: overlay, in-app skeleton and loaded page of `path`. */
async function openTabs(
  context: BrowserContext,
  page: Page,
  path: string,
  options: { ai?: boolean; ready: string; skeleton: string },
): Promise<{ boot: Page; skeleton: Page; loaded: Page }> {
  const user = options.ai ? undefined : demoUser(24);
  const prepare = async (tab: Page): Promise<void> => {
    // The default mock library: the tables were measured on it (the showcase scenario's link
    // count changes a number in the AI page's text, and with it the width where that line wraps).
    await silenceReminders(tab);
    await seedSession(tab, user);
    if (options.ai) {
      await seedAi(tab);
    }
    await tab.emulateMedia({ reducedMotion: 'reduce' });
  };

  const loaded = page;
  await prepare(loaded);
  await loaded.goto(path);
  await expect(loaded.locator(options.ready).first()).toBeVisible({ timeout: LOAD_MS });
  await expect(loaded.locator('main ui-skeleton')).toHaveCount(0, { timeout: LOAD_MS });
  // The fonts are in: a line wraps at the width of the loaded font, as the tables were measured.
  await settled(loaded);

  const skeleton = await context.newPage();
  await prepare(skeleton);
  await holdMockData(skeleton);
  await skeleton.goto(path);
  await expect(skeleton.locator(options.skeleton).first()).toBeVisible({ timeout: LOAD_MS });
  await settled(skeleton);

  const boot = await context.newPage();
  await prepare(boot);
  await seedSessionHint(boot);
  // `boot-skeleton.js` takes the overlay away after 15 s whatever happens: this tab keeps it.
  await boot.addInitScript(`(() => {
    const original = window.setTimeout.bind(window);
    window.setTimeout = (handler, delay, ...args) =>
      delay === 15000 ? 0 : original(handler, delay, ...args);
  })();`);
  await holdAppBundle(boot);
  await boot.goto(path, { waitUntil: 'commit' });
  await expect(boot.locator('[data-app-skeleton]')).toBeVisible({ timeout: LOAD_MS });
  await settled(boot);
  return { boot, skeleton, loaded };
}

function compare(
  label: string,
  width: number,
  reference: readonly number[],
  actual: readonly number[],
  skip: readonly number[],
  problems: string[],
): void {
  reference.forEach((height, index) => {
    if (skip.includes(index)) {
      return;
    }
    const other = actual[index];
    if (other === undefined || Math.abs(other - height) > HEIGHT_TOLERANCE_PX) {
      problems.push(
        `${width}px section ${index + 1}: ${label} ${other ?? 'missing'} vs page ${height}`,
      );
    }
  });
}

function settingsDrift(coarse: boolean): void {
  for (const entry of PAGES) {
    test(`Settings › ${entry.page}: the overlay and the skeleton follow the page at every table edge`, async ({
      page,
      context,
    }) => {
      test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');
      const rows = tableRows(entry.table);
      const coarseRows = coarse ? safeRows(`${entry.table}-coarse`) : [];
      const widths = [...new Set([...edgeWidths(rows), ...edgeWidths(coarseRows)])].sort(
        (a, b) => a - b,
      );
      const tabs = await openTabs(context, page, `/settings/${entry.page}`, {
        ai: entry.ai,
        ready: 'ui-settings-section',
        skeleton: 'main ui-settings-section, main ui-skeleton',
      });
      const all = [tabs.boot, tabs.skeleton, tabs.loaded];
      const problems: string[] = [];
      for (const width of widths) {
        await resizeAll(all, width);
        const boot = await heightsAt(tabs.boot, SECTIONS.boot, entry.sections);
        const skip = [
          ...(entry.skip ?? []),
          ...(coarse && width >= DESKTOP_MIN_WIDTH_PX ? (entry.skipTouchDesktop ?? []) : []),
        ];
        const [real, skeleton] = await Promise.all([
          heightsAt(tabs.loaded, SECTIONS.app, entry.sections, boot, skip),
          heightsAt(tabs.skeleton, SECTIONS.app, entry.sections, boot, skip),
        ]);
        compare('overlay', width, real, boot, skip, problems);
        compare('skeleton', width, real, skeleton, skip, problems);
      }
      expect(
        problems,
        `heights that differ from the loaded page (${widths.length} widths)`,
      ).toEqual([]);
    });
  }

  test('Revisit: the overlay and the skeleton cards are as tall as the page cards at every table edge', async ({
    page,
    context,
  }) => {
    test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');
    const widths = [
      ...new Set([
        ...edgeWidths(tableRows(coarse ? 'revisit-body-coarse' : 'revisit-body')),
        768,
        1280,
      ]),
    ].sort((a, b) => a - b);
    const tabs = await openTabs(context, page, '/revisit', {
      ready: '.revisit__cards .ui-card',
      skeleton: 'main .revisit__cards--loading .ui-skeleton__card',
    });
    const all = [tabs.boot, tabs.skeleton, tabs.loaded];
    const problems: string[] = [];
    for (const width of widths) {
      await resizeAll(all, width);
      const boot = await heightsAt(tabs.boot, '[data-app-skeleton] .boot__rv-card', 1);
      const [real, skeleton] = await Promise.all([
        heightsAt(tabs.loaded, 'main .revisit__cards .ui-card', 1, boot),
        heightsAt(tabs.skeleton, 'main .revisit__cards--loading .ui-skeleton__card', 1, boot),
      ]);
      compare('overlay card', width, real, boot, [], problems);
      compare('skeleton card', width, real, skeleton, [], problems);
    }
    expect(problems, `card heights that differ (${widths.length} widths)`).toEqual([]);
  });
}

/** The rows of a table, or none when the table does not exist (the page has no touch table). */
function safeRows(name: string): ReturnType<typeof tableRows> {
  try {
    return tableRows(name);
  } catch {
    return [];
  }
}

// A spec about a loading state or a layout shift needs the mock APIs' real latency (the default of
// `support/test.ts` is a tenth of it).
test.use({ mockLatencyScale: 1 });

// Three tabs and a resize to every table edge: a busy machine needs more than the default 30 s.
const DRIFT_TIMEOUT_MS = 120_000;

test.describe('skeleton heights follow the width, mouse (mock API)', () => {
  test.describe.configure({ timeout: DRIFT_TIMEOUT_MS });
  settingsDrift(false);
});

test.describe('skeleton heights follow the width, touch screen (mock API)', () => {
  test.describe.configure({ timeout: DRIFT_TIMEOUT_MS });
  test.use({ hasTouch: true, isMobile: true });
  settingsDrift(true);
});
