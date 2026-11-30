import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Freezes the three phases of a page load on purpose, so a test can measure each of them without
 * a slowed-down CPU or a race against the clock:
 *
 * 1. the boot overlay (`index.html`, `[data-app-skeleton]`): the app's bundle is held (`holdAppBundle`),
 * 2. the in-app skeleton: the mock APIs answer after a long time (`holdMockData`), so the loading
 *    state stays up,
 * 3. the loaded page: the hold is lifted and the page reloaded (`releaseMockData`).
 */

/** The app's script files, in the dev server (`main.js`) and in a build (`main-<hash>.js`). */
const APP_BUNDLE = /\/(main|polyfills|chunk)[-.\w]*\.js(\?.*)?$/;
// Same value as MOCK_LATENCY_SCALE_STORAGE_KEY (apps/web/src/app/features/links/models); the e2e
// project cannot import from apps/web.
const LATENCY_SCALE_KEY = 'sm-mock-latency-scale';
/** Long enough that no mock answers during a test (150 ms x 1000 = 150 s). */
const LATENCY_SCALE = 1000;

/** The top and bottom edge of a box, in CSS pixels of the viewport, unrounded. */
export interface EdgeBox {
  top: number;
  bottom: number;
}

/** One box of the page that must stay where it is from the overlay to the loaded page. */
export interface Anchor {
  /** Selector of the box inside the boot overlay. */
  boot: string;
  /** Selector of the box in the app: the in-app skeleton or the loaded page, whichever is there. */
  app: string;
  /** Which visible match to take (default the first). */
  nth?: number;
  /** Compare the bottom edge too: the tail of the page (the last section), not only its top. */
  tail?: boolean;
}

/** The three phases, in order. */
export const LOAD_PHASE = {
  Boot: 'boot overlay',
  Skeleton: 'in-app skeleton',
  Page: 'page',
} as const;
export type LoadPhase = (typeof LOAD_PHASE)[keyof typeof LOAD_PHASE];

/**
 * Holds every script of the app until the returned function is called: the document and
 * `boot-skeleton.js` load, the app does not start, the overlay stays up. Navigate with
 * `waitUntil: 'commit'` (the load event waits for the scripts).
 */
export async function holdAppBundle(page: Page): Promise<() => void> {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(APP_BUNDLE, async (route) => {
    await gate;
    await route.fallback();
  });
  return release;
}

/**
 * The mock APIs answer 1000 times slower in every document this tab opens from now on (until
 * `releaseMockData`): the loading state of a page stays up.
 */
export async function holdMockData(page: Page): Promise<void> {
  await page.addInitScript(
    ([key, scale]) => localStorage.setItem(key, scale),
    [LATENCY_SCALE_KEY, String(LATENCY_SCALE)],
  );
}

/** Lifts the hold: the next document loads at the normal speed (reload to see the loaded page). */
export async function releaseMockData(page: Page): Promise<void> {
  // Init scripts run in the order they were added: this one runs after the hold's.
  await page.addInitScript((key) => localStorage.removeItem(key), LATENCY_SCALE_KEY);
}

function visibleMatches(root: Locator, selector: string): Locator {
  return root.locator(`css=${selector} >> visible=true`);
}

async function edgeBox(root: Locator, selector: string, nth: number): Promise<EdgeBox | null> {
  const matches = visibleMatches(root, selector);
  if ((await matches.count()) <= nth) {
    return null;
  }
  const box = await matches.nth(nth).boundingBox();
  return box ? { top: box.y, bottom: box.y + box.height } : null;
}

/** The boxes of every anchor in one phase (null for an anchor that is not drawn). */
export async function readAnchors(
  page: Page,
  anchors: readonly Anchor[],
  phase: LoadPhase,
): Promise<Array<EdgeBox | null>> {
  const root =
    phase === LOAD_PHASE.Boot ? page.locator('[data-app-skeleton]') : page.locator('main');
  const boxes: Array<EdgeBox | null> = [];
  for (const anchor of anchors) {
    boxes.push(
      await edgeBox(root, phase === LOAD_PHASE.Boot ? anchor.boot : anchor.app, anchor.nth ?? 0),
    );
  }
  return boxes;
}

/**
 * Waits until every anchor is drawn in `phase` and has stopped moving (two reads 100 ms apart are
 * the same), then returns the boxes.
 */
export async function settledAnchors(
  page: Page,
  anchors: readonly Anchor[],
  phase: LoadPhase,
  timeout = 30_000,
): Promise<EdgeBox[]> {
  let result: EdgeBox[] = [];
  await expect(async () => {
    const first = await readAnchors(page, anchors, phase);
    await page.waitForTimeout(100);
    const second = await readAnchors(page, anchors, phase);
    const missing = anchors.filter((_, index) => first[index] === null || second[index] === null);
    expect(
      missing.map((anchor) => (phase === LOAD_PHASE.Boot ? anchor.boot : anchor.app)),
      `anchors not drawn in the ${phase}`,
    ).toEqual([]);
    expect(second, `anchors still moving in the ${phase}`).toEqual(first);
    result = second.filter((box): box is EdgeBox => box !== null);
  }).toPass({ timeout });
  return result;
}

export interface PhaseBoxes {
  phase: LoadPhase;
  boxes: EdgeBox[];
}

/**
 * Where an anchor moved between two phases (more than `tolerance` px, unrounded), as readable
 * lines. Every pair of consecutive phases is compared, and the first with the last (so small steps
 * cannot add up past the tolerance).
 */
export function anchorMoves(
  anchors: readonly Anchor[],
  phases: readonly PhaseBoxes[],
  tolerance: number,
): string[] {
  const pairs: Array<[PhaseBoxes, PhaseBoxes]> = [];
  for (let index = 1; index < phases.length; index++) {
    pairs.push([phases[index - 1], phases[index]]);
  }
  if (phases.length > 2) {
    pairs.push([phases[0], phases[phases.length - 1]]);
  }
  const moves: string[] = [];
  anchors.forEach((anchor, index) => {
    for (const [from, to] of pairs) {
      const edges = anchor.tail ? (['top', 'bottom'] as const) : (['top'] as const);
      for (const edge of edges) {
        const before = from.boxes[index][edge];
        const after = to.boxes[index][edge];
        if (Math.abs(after - before) > tolerance) {
          moves.push(
            `${anchor.app} nth ${anchor.nth ?? 0} ${edge}: ${before} (${from.phase}) -> ${after} (${to.phase})`,
          );
        }
      }
    }
  });
  return moves;
}

// Same value as STORAGE_KEY.SessionHint (apps/web/src/app/core/storage/models); the e2e project
// cannot import from apps/web.
const SESSION_HINT_KEY = 'sm-session-hint';

/**
 * What the app writes after a sign-in (`1`: a session may exist): `boot-skeleton.js` shows the
 * overlay on its next start. Saves the visit a test would make only for that.
 */
export async function seedSessionHint(page: Page): Promise<void> {
  await page.addInitScript(([key]) => localStorage.setItem(key, '1'), [SESSION_HINT_KEY]);
}
