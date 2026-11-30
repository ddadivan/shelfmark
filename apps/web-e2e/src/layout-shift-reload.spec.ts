import { type CDPSession, type Page } from '@playwright/test';
import { E2E_TAG } from './models/e2e-tag.const';
import { MOCK_LINKS_SCENARIO } from './models/mock-links-scenario.const';
import { seedAi } from './support/ai';
import { switchView, type LibraryView } from './support/library-toolbar';
import { seedSession } from './support/mock-session';
import { settled } from './support/settled';
import { isPhone, openSidebar } from './support/sidebar';
import { expect, test } from './support/test';

/**
 * Reload guard for the boot overlay and the in-app skeletons (apps/web/CLAUDE.md, "Skeletons and
 * the boot overlay"): after a warm visit (which stores the view, the Tidy entry, the folder shape,
 * ...) the page is reloaded with a slowed-down CPU, so the boot overlay and the loading skeleton
 * stay up long enough to be seen. Two things are checked:
 *
 * 1. Layout Shift: the `layout-shift` entries of the reload add up to at most `CLS_BUDGET`. They
 *    catch moves inside the app (a part that arrives late and pushes the rest down).
 * 2. Anchors: the overlay is `position: fixed` and the skeleton nodes are replaced by the real ones,
 *    and neither is a layout shift to the browser. So the top of a few boxes of the page (the first
 *    card, a heading, a section) is read on every frame, and it must be the same in the overlay,
 *    in the skeleton and on the loaded page.
 */

/** Measured at most 0.005 on the current code. A missing 76px Tidy row or 32px crumbs adds 0.02+. */
const CLS_BUDGET = 0.01;
/** Rounding of a box edge. */
const ANCHOR_TOLERANCE_PX = 1;
/** A slowed-down reload of the dev server takes seconds. */
const LOAD_MS = 30_000;
const CPU_SLOWDOWN = 6;
// Mirrors the demo library's folder name (DEMO_SEED_FOLDERS in apps/web, mock links scenario `showcase`).
const WORK_FOLDER = 'Work';
/** The first visit shows a card or a row of a feed, or the page's own `ready` box. */
const FIRST_VISIT_READY = 'app-link-card, app-link-row';

/** One box that must stay where it is from the boot overlay through the loading skeleton to the page. */
interface Anchor {
  /** Selector of the box inside the boot overlay (`[data-app-skeleton]`). */
  boot: string;
  /** Selector of the box in the app: the in-app skeleton or the loaded page (whichever is there). */
  app: string;
  /** Which visible match to take (default the first). */
  nth?: number;
}

interface Sample {
  boot: boolean;
  /** Top edge of every anchor in this frame, null while the anchor is not drawn. */
  tops: Array<number | null>;
}

interface RouteCase {
  name: string;
  path: string;
  /** The warm-up visit stores what the next reload reads (the feed's view, ...). */
  warm?: (page: Page) => Promise<void>;
  /** A box of the loaded page: the reload is done when it is visible and no skeleton is left. */
  ready: string;
  anchors: Anchor[];
  /** Mock account's AI on (Settings › AI draws its sections, Unsorted its Tidy row, only then). */
  ai?: boolean;
  /** Known gap of the boot overlay at phone width (a bug to fix, not a budget to widen): skips the phone run. */
  phoneGap?: string;
}

const CARD: Anchor = { boot: '.boot__card', app: '.ui-skeleton__card, app-link-card' };
const LIST_ROW: Anchor = { boot: '.boot__row', app: '.rows-sk__row, app-link-row' };
const HEADLINE: Anchor = { boot: '.boot__hl', app: '.rows-sk__headline, app-link-row' };

function feed(view: LibraryView): RouteCase['warm'] {
  return async (page) => {
    await switchView(page, view);
  };
}

function settingsPage(section: string, ai = false): RouteCase {
  return {
    name: `settings ${section}`,
    path: `/settings/${section}`,
    ready: 'ui-settings-section',
    ai,
    anchors: [
      { boot: '.boot__g-title', app: '.settings-header__title' },
      { boot: '.boot__s-section', app: 'ui-settings-section' },
      // Settings › AI draws one block for the sections under the switch while it loads, so only the
      // first section is comparable there.
      ...(ai
        ? []
        : [
            { boot: '.boot__s-section', app: 'ui-settings-section', nth: 1 },
            { boot: '.boot__s-section', app: 'ui-settings-section', nth: 2 },
          ]),
    ],
  };
}

const ROUTES: RouteCase[] = [
  { name: 'links grid', path: '/links', ready: 'app-link-card', anchors: [CARD] },
  {
    name: 'links list',
    path: '/links',
    warm: feed('List'),
    ready: 'app-link-row',
    anchors: [LIST_ROW],
  },
  {
    name: 'links headlines',
    path: '/links',
    warm: feed('Headlines'),
    ready: 'app-link-row',
    anchors: [HEADLINE],
  },
  {
    // AI on: Unsorted then offers "Tidy with suggestions", a 76px row the overlay keeps room for
    // once the warm-up visit has stored that it showed (`sm-tidy-entry`).
    name: 'unsorted',
    path: '/unsorted',
    warm: async (page) => {
      await expect(page.getByRole('link', { name: /^Tidy with suggestions/ })).toBeVisible();
    },
    ready: 'app-link-card',
    ai: true,
    anchors: [CARD],
  },
  { name: 'favorites', path: '/favorites', ready: 'app-link-card', anchors: [CARD] },
  {
    // Work holds Angular, with Signals and Forms, in the demo library: its page draws the
    // crumbs and a row of subfolder chips above the feed, so it is the one that needs the most room.
    name: 'folder with subfolders',
    path: '/links',
    warm: async (page) => {
      await openSidebar(page);
      await page.getByRole('treeitem', { name: new RegExp(`^${WORK_FOLDER}\\b`) }).click();
      await expect(page).toHaveURL(/\/folders\//);
    },
    ready: 'app-link-card',
    anchors: [CARD],
  },
  {
    name: 'today',
    path: '/today',
    phoneGap: 'Back to these starts 2px lower in the app than in the boot overlay at 360px',
    ready: '.today-section',
    anchors: [
      { boot: '.boot__today-title', app: '.today__title' },
      { boot: '.boot__sec', app: '.today-section' },
      { boot: '.boot__two', app: '.today__two' },
    ],
  },
  {
    name: 'recent',
    path: '/recent',
    phoneGap:
      'the overlay has no second row for Clear history: the filter row is 202px in it, 258px in the app at 360px',
    ready: 'app-link-history-row',
    anchors: [
      { boot: '.boot__recent-title', app: '.recent-page__title' },
      { boot: '.boot__tools', app: '.recent-history__tools' },
      { boot: '.boot__hgroup', app: 'ui-history-group' },
    ],
  },
  {
    name: 'tags',
    path: '/tags',
    ready: '.tags--page .tags__body',
    // Only the heading: the placeholder chips are bars centred in the chip's line box, so their
    // edge sits 2px off the real chip by design.
    anchors: [{ boot: '.boot__g-title', app: '.tags--page .tags__heading' }],
  },
  {
    name: 'revisit',
    path: '/revisit',
    phoneGap:
      'the lead wraps in the app: the first group is 160px in the overlay, 182px in the app at 360px',
    ready: '.revisit__group',
    anchors: [
      { boot: '.boot__g-title', app: '.revisit__title' },
      { boot: '.boot__rv-group', app: '.revisit__group' },
      { boot: '.boot__rv-group', app: '.revisit__group', nth: 1 },
      { boot: '.boot__rv-group', app: '.revisit__group', nth: 2 },
    ],
  },
  settingsPage('account'),
  settingsPage('appearance'),
  settingsPage('library'),
  settingsPage('ai', true),
];

/**
 * Starts recording before the page runs: every `layout-shift` entry, and on each animation frame
 * the top of the anchors in the boot overlay or the app (a frame is kept when something moved).
 * String script: this project has no DOM lib, and the code runs in the browser anyway.
 */
async function record(page: Page, anchors: Anchor[]): Promise<void> {
  await page.addInitScript(`(() => {
    const anchors = ${JSON.stringify(anchors)};
    window.__shifts = [];
    window.__samples = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__shifts.push(entry.value);
    }).observe({ type: 'layout-shift', buffered: true });
    const visible = (el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    let last = '';
    const tick = () => {
      const overlay = document.querySelector('[data-app-skeleton]');
      const boot = !!overlay && getComputedStyle(overlay).display !== 'none';
      const root = boot ? overlay : document.querySelector('main');
      const tops = anchors.map((anchor) => {
        if (!root) return null;
        const found = [...root.querySelectorAll(boot ? anchor.boot : anchor.app)].filter(visible);
        const el = found[anchor.nth ?? 0];
        return el ? Math.round(el.getBoundingClientRect().top) : null;
      });
      const key = boot + ':' + tops.join(',');
      if (key !== last) {
        last = key;
        window.__samples.push({ boot, tops });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })();`);
}

async function slowDown(cdp: CDPSession | null, rate: number): Promise<void> {
  await cdp?.send('Emulation.setCPUThrottlingRate', { rate });
}

/** Where an anchor moved between two frames where it was drawn, or null when it never moved. */
function firstMove(samples: Sample[], index: number): string | null {
  let previous: { top: number; boot: boolean } | null = null;
  for (const sample of samples) {
    const top = sample.tops[index];
    if (top === null || top === undefined) {
      continue;
    }
    if (previous && Math.abs(top - previous.top) > ANCHOR_TOLERANCE_PX) {
      const from = previous.boot ? 'boot overlay' : 'app';
      return `${previous.top}px (${from}) -> ${top}px (${sample.boot ? 'boot overlay' : 'app'})`;
    }
    previous = { top, boot: sample.boot };
  }
  return null;
}

/** Warms the route up, reloads it with a slowed-down CPU and checks the anchors and the CLS. */
async function expectStableReload(page: Page, route: RouteCase): Promise<void> {
  // The demo library: a due and an upcoming reminder, links saved this week (the pages the
  // skeletons were measured on). A reload keeps it (session storage), the toast stays quiet.
  await page.addInitScript(
    ([key, value]) => sessionStorage.setItem(key, value),
    [MOCK_LINKS_SCENARIO.key, MOCK_LINKS_SCENARIO.showcase],
  );
  await page.addInitScript(`localStorage.setItem('sm-reminders-seen', '9999-12-31T00:00:00.000Z')`);
  await seedSession(page);
  if (route.ai) {
    await seedAi(page);
  }
  await record(page, route.anchors);

  await page.goto(route.path);
  await expect(page.locator(`${FIRST_VISIT_READY}, ${route.ready}`).first()).toBeVisible();
  await route.warm?.(page);
  await expect(page.locator(route.ready).first()).toBeVisible();
  await settled(page);

  const cdp = await page.context().newCDPSession(page);
  await slowDown(cdp, CPU_SLOWDOWN);
  await page.reload();
  await expect(page.locator(route.ready).first()).toBeVisible({ timeout: LOAD_MS });
  await expect(page.locator('ui-skeleton, app-library-rows-skeleton')).toHaveCount(0, {
    timeout: LOAD_MS,
  });
  await slowDown(cdp, 1);
  // Late shifts (fonts, enter animations) are in once the page has settled.
  await settled(page);

  const samples = await page.evaluate<Sample[]>('window.__samples');
  const shifts = await page.evaluate<number[]>('window.__shifts');
  const cls = shifts.reduce((sum, value) => sum + value, 0);
  // The overlay was on screen (else the anchors below prove nothing).
  expect(
    samples.some((sample) => sample.boot),
    'the boot overlay showed during the reload',
  ).toBe(true);
  route.anchors.forEach((anchor, index) => {
    expect(firstMove(samples, index), `${anchor.app} nth ${anchor.nth ?? 0} moved`).toBeNull();
  });
  expect(cls, 'cumulative layout shift of the reload').toBeLessThanOrEqual(CLS_BUDGET);
}

test.describe('no layout shift on reload (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');
  // The slowed-down reload is Chromium only (CDP); every project here runs Chromium.
  test.skip(({ browserName }) => browserName !== 'chromium', 'CPU throttling needs CDP');
  // The phone project's width with a mouse and a fine pointer: on a coarse pointer the boot overlay
  // is 12px short of the app on the phone pages (see the fixme below), which is not what the
  // routes here are about.
  test.use({ hasTouch: false, isMobile: false });

  for (const route of ROUTES) {
    test(
      `${route.name} keeps its place and adds no layout shift when reloaded`,
      { tag: E2E_TAG.Phone },
      async ({ page }) => {
        test.fixme(!!route.phoneGap && isPhone(page), route.phoneGap);
        await expectStableReload(page, route);
      },
    );
  }
});

test.describe('no layout shift on reload with a touch screen (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');
  test.skip(({ browserName }) => browserName !== 'chromium', 'CPU throttling needs CDP');

  test(
    'all links keeps its place on a coarse pointer',
    { tag: E2E_TAG.Phone },
    async ({ page }) => {
      // Known bug: with `pointer: coarse` the boot overlay draws the first card at 176px and the
      // app at 188px (360px wide), 12px lower on every phone page (settings titles 56 -> 68 too).
      // Remove the fixme once the overlay's top bar follows the touch sizes.
      test.fixme(true, 'boot overlay is 12px short of the app on a coarse pointer');
      await expectStableReload(page, ROUTES[0]);
    },
  );
});
