import { type Page } from '@playwright/test';
import { E2E_TAG } from './models/e2e-tag.const';
import { MOCK_LINKS_SCENARIO } from './models/mock-links-scenario.const';
import { seedAi } from './support/ai';
import { switchView, type LibraryView } from './support/library-toolbar';
import { observeLayoutShifts, takeShiftTotal } from './support/layout-shift-observer';
import {
  anchorMoves,
  holdAppBundle,
  holdMockData,
  LOAD_PHASE,
  releaseMockData,
  seedSessionHint,
  settledAnchors,
  type Anchor,
} from './support/load-phases';
import { seedSession } from './support/mock-session';
import { silenceReminders } from './support/reminders';
import { settled } from './support/settled';
import { isCompact, openSidebar } from './support/sidebar';
import { expect, test } from './support/test';

/**
 * Reload guard for the boot overlay and the in-app skeletons (apps/web/CLAUDE.md, "Skeletons and
 * the boot overlay"). A warm visit stores what the next load reads (the view, the Tidy entry, the
 * folder shape, ...); then the load is taken apart on purpose (`support/load-phases.ts`), with no
 * slowed-down CPU and no timing:
 *
 * 1. boot overlay: the app's scripts are held, so only `index.html`'s overlay is on screen,
 * 2. in-app skeleton: the mock APIs are held (1000 times slower), so the loading state stays up,
 * 3. page: the hold is lifted and the page reloaded.
 *
 * The overlay is `position: fixed` and the skeleton nodes are replaced by the real ones, so the
 * browser reports none of those moves as a layout shift. The test reads the top (and, for the tail
 * of a page, the bottom) of a few boxes in each phase, unrounded, and they must not differ by more
 * than `ANCHOR_TOLERANCE_PX` between neighbouring phases, nor between the first and the last.
 * The `layout-shift` entries of the last load add up to at most `CLS_BUDGET`: they catch moves
 * inside the app (a part that arrives late and pushes the rest down). Reduced motion is emulated,
 * so no enter animation moves a box while it is read.
 */

/** A missing 76px Tidy row or 32px crumbs adds 0.02 and more; the page's own settling adds none. */
const CLS_BUDGET = 0.008;
/** Same box in two phases: rounding of the layout engine (1/64 px) and a text bar's centring. */
const ANCHOR_TOLERANCE_PX = 1;
const LOAD_MS = 30_000;
// Mirrors the demo library's folder name (DEMO_SEED_FOLDERS in apps/web, mock links scenario `showcase`).
const WORK_FOLDER = 'Work';
/** The first visit shows a card or a row of a feed, or the page's own `ready` box. */
const FIRST_VISIT_READY = 'app-link-card, app-link-row';

interface RouteCase {
  name: string;
  path: string;
  /** The warm-up visit stores what the next reload reads (the feed's view, ...). */
  warm?: (page: Page) => Promise<void>;
  /** A box of the loaded page: the reload is done when it is visible and no skeleton is left. */
  ready: string;
  anchors: Anchor[] | ((page: Page) => Anchor[]);
  /** Mock account's AI on (Settings › AI draws its sections, Unsorted its Tidy row, only then). */
  ai?: boolean;
  /** Ask your shelf on as well (the Ask page is only for an account with Ask on). */
  ask?: boolean;
  /**
   * A route guard that waits for the mock data holds the first navigation: the app draws nothing
   * (no shell, no in-app skeleton) until it answers, so only the overlay and the page are compared.
   */
  guarded?: boolean;
}

const CARD: Anchor = { boot: '.boot__card', app: '.ui-skeleton__card, .ui-card' };
const LIST_ROW: Anchor = { boot: '.boot__row', app: '.rows-sk__row, .ui-list-item' };
const HEADLINE: Anchor = { boot: '.boot__hl', app: '.rows-sk__headline, .ui-list-item' };

function feed(view: LibraryView): RouteCase['warm'] {
  return async (page) => {
    await switchView(page, view);
  };
}

/** A settings page: the title, then the tops of its first `sections` sections, the last with its bottom. */
function settingsPage(section: string, sections: number, ai = false): RouteCase {
  return {
    name: `settings ${section}`,
    path: `/settings/${section}`,
    ready: 'ui-settings-section',
    ai,
    anchors: [
      { boot: '.boot__g-title', app: '.settings-header__title' },
      // Settings › AI and Notifications draw blocks (not sections) for what the answer adds while it loads.
      ...Array.from({ length: sections }, (_, nth) => ({
        boot: '.boot__s-section',
        app: 'ui-settings-section, .ai-settings__sk-section, .notifications__sk',
        nth,
        tail: nth === sections - 1,
      })),
    ],
  };
}

/**
 * Ask your shelf: no header row, so the page starts at the top of the column. The conversations
 * card is the desktop's (from 64em); the start's spark tile and the question box are every width's.
 */
function askAnchors(page: Page): Anchor[] {
  return [
    ...(isCompact(page)
      ? []
      : [{ boot: '.boot__ask-side', app: '.ask-page__history' } satisfies Anchor]),
    { boot: '.boot__ask-tile', app: '.ask-conversation__spark, .ask-sk__tile' },
    {
      boot: '.boot__ask-composer',
      app: 'app-ask-composer .ask-composer__form, .ask-sk__composer',
      tail: true,
    },
  ];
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
    ready: 'app-link-history-row',
    anchors: [
      { boot: '.boot__recent-title', app: '.recent-page__title' },
      { boot: '.boot__tools', app: '.recent-history__tools' },
      { boot: '.boot__hgroup', app: 'ui-history-group, .recent-history__sk-group' },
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
    ready: '.revisit__group',
    anchors: [
      { boot: '.boot__g-title', app: '.revisit__title' },
      { boot: '.boot__rv-group', app: '.revisit__group' },
      { boot: '.boot__rv-group', app: '.revisit__group', nth: 1 },
      { boot: '.boot__rv-group', app: '.revisit__group', nth: 2 },
    ],
  },
  {
    // No header row (the page has its own search): the title block, the tools row, then the first group
    // (the groups' heights are data, so the ones below it are left out).
    name: 'highlights',
    path: '/highlights',
    ready: 'app-highlights-group',
    anchors: [
      { boot: '.boot__g-title', app: '.highlights__title' },
      { boot: '.boot__hls-tools', app: '.highlights__tools' },
      { boot: '.boot__hls-group', app: '.highlights__sk, app-highlights-group' },
    ],
  },
  settingsPage('account', 4),
  settingsPage('appearance', 3),
  // The Rules section holds the account's rules: its height is data, so the anchors stop above it.
  settingsPage('library', 2),
  settingsPage('notifications', 4),
  settingsPage('ai', 4, true),
  {
    name: 'ask',
    path: '/ask',
    ready: '.ask-page__main',
    ai: true,
    ask: true,
    anchors: askAnchors,
  },
];

/** Warms the route up, then measures the overlay, the in-app skeleton and the loaded page. */
async function expectStableLoad(page: Page, route: RouteCase): Promise<void> {
  const anchors = typeof route.anchors === 'function' ? route.anchors(page) : route.anchors;
  // The demo library: a due and an upcoming reminder, links saved this week (the pages the
  // skeletons were measured on). A reload keeps it (session storage).
  await page.addInitScript(
    ([key, value]) => sessionStorage.setItem(key, value),
    [MOCK_LINKS_SCENARIO.key, MOCK_LINKS_SCENARIO.showcase],
  );
  await silenceReminders(page);
  await seedSession(page);
  if (route.ai) {
    await seedAi(page, route.ask ? { enabled: true, ask: true } : { enabled: true });
  }
  await observeLayoutShifts(page);

  // Only a page that stores something the next load reads (a view, the Tidy entry, a folder's
  // chips) needs a visit first; the session hint of the others is seeded.
  if (route.warm) {
    await test.step('warm visit', async () => {
      await page.goto(route.path);
      await expect(page.locator(`${FIRST_VISIT_READY}, ${route.ready}`).first()).toBeVisible({
        timeout: LOAD_MS,
      });
      await route.warm?.(page);
      await expect(page.locator(route.ready).first()).toBeVisible({ timeout: LOAD_MS });
      // A soft navigation of the app (a view switch) can replace the document context once.
      await expect(() => settled(page)).toPass();
    });
  } else {
    await seedSessionHint(page);
  }

  const releaseBundle = await holdAppBundle(page);
  await holdMockData(page);
  await page.goto(route.path, { waitUntil: 'commit' });
  const boot = await test.step(LOAD_PHASE.Boot, async () => {
    await expect(page.locator('[data-app-skeleton]')).toBeVisible();
    return settledAnchors(page, anchors, LOAD_PHASE.Boot, LOAD_MS);
  });

  releaseBundle();
  const skeleton = await test.step(LOAD_PHASE.Skeleton, async () => {
    if (route.guarded) {
      return [];
    }
    // The overlay leaves once the shell is drawn; the page's data is still out.
    await expect(page.locator('[data-app-skeleton]')).toHaveCount(0, { timeout: LOAD_MS });
    return settledAnchors(page, anchors, LOAD_PHASE.Skeleton, LOAD_MS);
  });

  await releaseMockData(page);
  await page.reload();
  const loaded = await test.step(LOAD_PHASE.Page, async () => {
    await expect(page.locator(route.ready).first()).toBeVisible({ timeout: LOAD_MS });
    await expect(page.locator('ui-skeleton, app-library-rows-skeleton')).toHaveCount(0, {
      timeout: LOAD_MS,
    });
    await expect(() => settled(page)).toPass();
    return settledAnchors(page, anchors, LOAD_PHASE.Page, LOAD_MS);
  });

  expect(
    anchorMoves(
      anchors,
      [
        { phase: LOAD_PHASE.Boot, boxes: boot },
        ...(route.guarded ? [] : [{ phase: LOAD_PHASE.Skeleton, boxes: skeleton }]),
        { phase: LOAD_PHASE.Page, boxes: loaded },
      ],
      ANCHOR_TOLERANCE_PX,
    ),
    'boxes that moved between the overlay, the skeleton and the page',
  ).toEqual([]);
  expect(await takeShiftTotal(page), 'layout shift score of the last load').toBeLessThanOrEqual(
    CLS_BUDGET,
  );
}

// A spec about a loading state or a layout shift needs the mock APIs' real latency (the default of
// `support/test.ts` is a tenth of it).
test.use({ mockLatencyScale: 1 });

test.describe('no layout shift on reload (mock API)', () => {
  // Three loads of the page, each held and released: a busy machine needs more than 30 s.
  test.describe.configure({ timeout: 90_000 });
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  for (const route of ROUTES) {
    test(
      `${route.name} keeps its place and adds no layout shift when it loads`,
      { tag: E2E_TAG.Mobile },
      async ({ page }) => {
        await expectStableLoad(page, route);
      },
    );
  }
});
