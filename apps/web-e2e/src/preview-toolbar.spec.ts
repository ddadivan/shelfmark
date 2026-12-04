import { type BrowserContext, type Locator, type Page } from '@playwright/test';
import { COLOR_SCHEME } from './models/color-scheme.const';
import { openCardMenu } from './support/card-menu';
import { seedSession } from './support/mock-session';
import { expect, test } from './support/test';

// The showcase library has related links for this one; AI with Ask and search by meaning on shows
// every tool of the head at once (Related, Ask, Notebook, Open, star, Wider, Details).
const FIRST = 'Nano Puff jacket';
// Same values as MOCK_LINKS_SCENARIO_KEY / Showcase and MOCK_AI_STORAGE_KEY in apps/web.
const SCENARIO_KEY = 'sm-mock-links-scenario';
const SHOWCASE = 'showcase';
const MOCK_AI_KEY = 'sm-mock-ai';
const SEEDED_FLAG = 'preview-toolbar-seeded';
const REM = 16;
// Panel widths in rem, one or more per stage of the head (`PREVIEW_HEAD_WIDTH`: Full from 68,
// Icons from 57, Folded from 48, Rows below; the smallest panel the resize handle allows is 30).
const WIDTHS = [30, 42, 52, 62, 76];
const TWO_ROWS = 2;
// A row is a band of centres within this many px (the buttons are 32px tall).
const ROW_TOLERANCE = 12;
const FOLDED_BELOW = 57;
const ICONS_BELOW = 68;
const ROWS_BELOW = 48;
// On row 2 each of these folds into ⋯ below its width (rem), Wider first; the star never does.
const ROW_FOLD_BELOW = { 'Wider preview': 34.5, Details: 32.5, 'Ask about this article': 31 };

/** Whether the head holds `name` in ⋯ at a panel `rem` wide: all four on one row below 57rem, only what row 2 lacks room for below 48rem. */
function inMenu(name: string, rem: number): boolean {
  if (rem >= ROWS_BELOW) {
    return rem < FOLDED_BELOW;
  }
  const line = ROW_FOLD_BELOW[name as keyof typeof ROW_FOLD_BELOW];
  return line !== undefined && rem < line;
}
// A stated width, a few px of rounding off the drag.
const WIDTH_SLACK = 12;
// The title's side padding (4px each) inside its minimum width.
const TITLE_PADDING = 8;
const SHOTS = process.env['PREVIEW_TOOLBAR_SHOTS'];

async function fakeThirdPartyPages(context: BrowserContext): Promise<void> {
  await context.route(/^https:\/\/(?!localhost|127\.0\.0\.1)/, (route) =>
    route.request().resourceType() === 'document'
      ? route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><title>Third party</title><h1>A third-party page</h1>',
        })
      : route.abort(),
  );
}

async function seedFullHead(page: Page): Promise<void> {
  await page.addInitScript(
    ([scenarioKey, scenario, key, flag, value]) => {
      sessionStorage.setItem(scenarioKey, scenario);
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1');
        localStorage.setItem(key, value);
      }
    },
    [
      SCENARIO_KEY,
      SHOWCASE,
      MOCK_AI_KEY,
      SEEDED_FLAG,
      JSON.stringify({
        settings: { enabled: true, meaningSearch: true, ask: true },
        introSeen: true,
      }),
    ],
  );
  await seedSession(page);
}

/** The split panel in Reader mode (every tool shows), on a wide desktop. */
async function openPanel(page: Page): Promise<Locator> {
  await page.setViewportSize({ width: 1920, height: 900 });
  await fakeThirdPartyPages(page.context());
  await seedFullHead(page);
  await page.goto('/links');
  await expect(page.locator('ui-card').first()).toBeVisible();
  await openCardMenu(
    page.locator('app-link-card', { hasText: FIRST }).first(),
    `Actions for ${FIRST}`,
  );
  await page.getByRole('menuitem', { name: /Preview here/ }).click();
  const panel = page.getByRole('region', { name: `Preview: ${FIRST}` });
  await expect(panel).toBeVisible();
  await panel.getByRole('radio', { name: 'Reader' }).dispatchEvent('click');
  await expect(page.locator('ui-reader p').first()).toBeVisible();
  await expect(panel.getByRole('button', { name: /^Related · \d+$/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Ask about this article' })).toBeVisible();
  return panel;
}

async function width(locator: Locator): Promise<number> {
  return (await locator.boundingBox())?.width ?? 0;
}

/** Drags the resize handle until the panel is about `rem` wide; returns the real width in rem. */
async function resizePanel(page: Page, panel: Locator, rem: number): Promise<number> {
  const handle = page.getByRole('separator', { name: 'Resize the list' });
  const box = await handle.boundingBox();
  if (box === null) {
    throw new Error('No resize handle');
  }
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Moving right by the difference leaves a narrower panel by the same amount.
  const now = await width(panel);
  await page.mouse.move(x + (now - rem * REM), y, { steps: 6 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.abs((await width(panel)) - rem * REM))
    .toBeLessThan(WIDTH_SLACK);
  return (await width(panel)) / REM;
}

interface HeadState {
  rows: number;
  titleWidth: number;
  modeWidth: number;
  fullY: number;
  closeY: number;
  prevY: number;
}

/** The head's controls and title, grouped into rows by their vertical centre. */
async function readHead(panel: Locator): Promise<HeadState> {
  const bar = panel.getByRole('toolbar', { name: 'Preview actions' });
  const items = bar.locator('button, [role="radiogroup"], h2');
  const centres: number[] = [];
  for (const item of await items.all()) {
    const box = await item.boundingBox();
    if (box !== null && box.width > 0 && box.height > 0) {
      centres.push(box.y + box.height / 2);
    }
  }
  centres.sort((a, b) => a - b);
  let rows = 0;
  let last = Number.NEGATIVE_INFINITY;
  for (const y of centres) {
    if (y - last > ROW_TOLERANCE) {
      rows += 1;
    }
    last = y;
  }
  const centre = async (locator: Locator): Promise<number> => {
    const box = await locator.boundingBox();
    return box === null ? Number.NaN : box.y + box.height / 2;
  };
  return {
    rows,
    titleWidth: await width(bar.getByRole('heading')),
    modeWidth: await width(bar.getByRole('radiogroup')),
    fullY: await centre(bar.getByRole('button', { name: /full screen/i })),
    closeY: await centre(bar.getByRole('button', { name: 'Close preview' })),
    prevY: await centre(bar.getByRole('button', { name: 'Previous link' })),
  };
}

test.describe('link preview head folds with the panel width (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test('is never more than two rows, keeps Site | Reader whole and full screen with × on row 1', async ({
    page,
  }) => {
    const panel = await openPanel(page);
    const bar = panel.getByRole('toolbar', { name: 'Preview actions' });
    let modeWidth = 0;
    for (const target of [...WIDTHS].sort((a, b) => b - a)) {
      const rem = await resizePanel(page, panel, target);
      const head = await readHead(panel);
      const label = `panel ${rem.toFixed(1)}rem`;
      expect(head.rows, `${label}: rows`).toBeLessThanOrEqual(TWO_ROWS);
      expect(head.rows, `${label}: rows`).toBe(rem < ROWS_BELOW ? TWO_ROWS : 1);
      // Full screen and × stay on the title's row, whatever the width.
      expect(Math.abs(head.fullY - head.prevY), `${label}: full screen`).toBeLessThan(
        ROW_TOLERANCE,
      );
      expect(Math.abs(head.closeY - head.prevY), `${label}: close`).toBeLessThan(ROW_TOLERANCE);
      // The title keeps room to read: 10rem on one row, 6rem when the tools have their own.
      expect(head.titleWidth, `${label}: title`).toBeGreaterThanOrEqual(
        (rem < ROWS_BELOW ? 6 : 10) * REM - TITLE_PADDING,
      );
      // Site | Reader keeps its content width at every panel width, and both words are whole.
      modeWidth ||= head.modeWidth;
      expect(head.modeWidth, `${label}: switch`).toBeCloseTo(modeWidth, 0);
      for (const name of ['Site', 'Reader']) {
        const whole = await bar
          .getByText(name, { exact: true })
          .first()
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
        expect(whole, `${label}: ${name} label`).toBe(true);
      }
      // Wider and Ask are in the head until the panel folds them into ⋯.
      for (const name of ['Wider preview', 'Ask about this article', 'Details', 'Favorite']) {
        const button = bar.getByRole('button', { name });
        if (inMenu(name, rem)) {
          await expect(button, `${label}: ${name}`).toBeHidden();
        } else {
          await expect(button, `${label}: ${name}`).toBeVisible();
        }
      }
    }
  });

  test('words turn into icons, then four buttons move into ⋯ with their state', async ({
    page,
  }) => {
    const panel = await openPanel(page);
    const bar = panel.getByRole('toolbar', { name: 'Preview actions' });
    const labelWidth = (name: RegExp): Promise<number> =>
      width(bar.getByText(name, { exact: true }));

    const wide = await resizePanel(page, panel, 76);
    expect(wide).toBeGreaterThanOrEqual(ICONS_BELOW);
    // Everything with its words.
    expect(await labelWidth(/^Open$/)).toBeGreaterThan(0);
    expect(await labelWidth(/^Notebook$/)).toBeGreaterThan(0);
    await expect(bar.getByRole('button', { name: 'Wider preview' })).toBeVisible();

    const icons = await resizePanel(page, panel, 62);
    expect(icons).toBeLessThan(ICONS_BELOW);
    expect(icons).toBeGreaterThanOrEqual(FOLDED_BELOW);
    // Notebook and Open are icons now (their words stay the accessible names); the four buttons
    // are still there.
    expect(await labelWidth(/^Open$/)).toBeLessThan(2);
    expect(await labelWidth(/^Notebook$/)).toBeLessThan(2);
    for (const name of ['Wider preview', 'Details', 'Favorite', 'Ask about this article']) {
      await expect(bar.getByRole('button', { name })).toBeVisible();
    }

    const folded = await resizePanel(page, panel, 52);
    expect(folded).toBeLessThan(FOLDED_BELOW);
    expect(folded).toBeGreaterThanOrEqual(ROWS_BELOW);
    for (const name of ['Wider preview', 'Details', 'Favorite', 'Ask about this article']) {
      await expect(bar.getByRole('button', { name })).toBeHidden();
    }
    // They are in ⋯, keeping their state: Details and Ask are checkable, Wider too.
    await bar.getByRole('button', { name: 'More actions' }).click();
    const menu = page.getByRole('menu', { name: 'More actions' });
    await expect(menu.getByRole('menuitemcheckbox', { name: 'Details' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(menu.getByRole('menuitemcheckbox', { name: 'Wider preview' })).toBeVisible();
    await expect(
      menu.getByRole('menuitemcheckbox', { name: 'Ask about this article' }),
    ).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: /favorites/ })).toBeVisible();
    await menu.getByRole('menuitemcheckbox', { name: 'Details' }).click();
    await expect(panel.locator('app-preview-details')).toBeVisible();
    await bar.getByRole('button', { name: 'More actions' }).click();
    await expect(
      page.getByRole('menu', { name: 'More actions' }).getByRole('menuitemcheckbox', {
        name: 'Details',
      }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  test('moves the tools to a second row below 48rem and spreads them', async ({ page }) => {
    const panel = await openPanel(page);
    const bar = panel.getByRole('toolbar', { name: 'Preview actions' });
    const rem = await resizePanel(page, panel, 40);
    expect(rem).toBeLessThan(ROWS_BELOW);
    const head = await readHead(panel);
    expect(head.rows).toBe(TWO_ROWS);
    // Row 2 reaches both edges of the bar: the first tool (Related) at the start, ⋯ at the end.
    const barBox = await bar.boundingBox();
    const firstBox = await bar.getByRole('button', { name: /^Related · \d+$/ }).boundingBox();
    const moreBox = await bar.getByRole('button', { name: 'More actions' }).boundingBox();
    expect(barBox).not.toBeNull();
    expect(moreBox!.y).toBeGreaterThan(head.prevY + ROW_TOLERANCE);
    expect(moreBox!.x + moreBox!.width).toBeGreaterThan(barBox!.x + barBox!.width - 2 * REM);
    expect(firstBox!.x).toBeLessThan(barBox!.x + 2 * REM);
    expect(firstBox!.y).toBeGreaterThan(head.prevY + ROW_TOLERANCE);
    // Wider, Details, Ask and the star are back as icon buttons on row 2, with their state.
    for (const name of ['Wider preview', 'Details', 'Ask about this article', 'Favorite']) {
      const box = await bar.getByRole('button', { name }).boundingBox();
      expect(box, name).not.toBeNull();
      expect(box!.y, name).toBeGreaterThan(head.prevY + ROW_TOLERANCE);
    }
    await expect(bar.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await bar.getByRole('button', { name: 'Details' }).click();
    await expect(bar.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await bar.getByRole('button', { name: 'Details' }).click();
  });

  test('on row 2 only what does not fit folds into ⋯, Wider first, and nothing overflows', async ({
    page,
  }) => {
    const panel = await openPanel(page);
    const bar = panel.getByRole('toolbar', { name: 'Preview actions' });
    for (const target of [36, 33.5, 31.8, 30]) {
      const rem = await resizePanel(page, panel, target);
      const barBox = await bar.boundingBox();
      for (const name of ['Wider preview', 'Details', 'Ask about this article', 'Favorite']) {
        const button = bar.getByRole('button', { name });
        if (inMenu(name, rem)) {
          await expect(button, `${rem.toFixed(1)}rem ${name}`).toBeHidden();
        } else {
          await expect(button, `${rem.toFixed(1)}rem ${name}`).toBeVisible();
        }
      }
      // Everything that stays fits inside the bar.
      const more = await bar.getByRole('button', { name: 'More actions' }).boundingBox();
      expect(more!.x + more!.width, `${rem.toFixed(1)}rem: ⋯ inside`).toBeLessThanOrEqual(
        barBox!.x + barBox!.width,
      );
      const first = await bar.getByRole('button', { name: /^Related · \d+$/ }).boundingBox();
      expect(first!.x, `${rem.toFixed(1)}rem: Related inside`).toBeGreaterThanOrEqual(barBox!.x);
      expect((await readHead(panel)).rows).toBe(TWO_ROWS);
    }
    // What folded is in ⋯ with its state.
    await bar.getByRole('button', { name: 'More actions' }).click();
    const menu = page.getByRole('menu', { name: 'More actions' });
    for (const name of ['Wider preview', 'Details', 'Ask about this article']) {
      await expect(menu.getByRole('menuitemcheckbox', { name })).toBeVisible();
    }
  });

  test('has the same stages when the list is hidden (Wider) and in full screen', async ({
    page,
  }) => {
    const panel = await openPanel(page);
    await panel.getByRole('button', { name: 'Wider preview' }).click();
    await expect(panel.getByRole('button', { name: 'Narrower preview' })).toBeVisible();
    const head = await readHead(panel);
    expect(head.rows).toBe(1);
    expect(Math.abs(head.closeY - head.prevY)).toBeLessThan(ROW_TOLERANCE);
    await panel.getByRole('button', { name: 'Full screen' }).click();
    await expect(panel.getByRole('button', { name: 'Exit full screen' })).toBeVisible();
    const full = await readHead(panel);
    expect(full.rows).toBe(1);
    expect(full.titleWidth).toBeGreaterThan(10 * REM);
  });
});

test.describe('link preview head, pushed page (tablet width)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  for (const [viewport, rows] of [
    [1100, 1],
    [900, 1],
    [720, 1],
    [640, 2],
  ] as const) {
    test(`stays within two rows and keeps Site | Reader whole at ${viewport}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport, height: 900 });
      await fakeThirdPartyPages(page.context());
      await seedFullHead(page);
      await page.goto('/links');
      await expect(page.locator('ui-card').first()).toBeVisible();
      await openCardMenu(
        page.locator('app-link-card', { hasText: FIRST }).first(),
        `Actions for ${FIRST}`,
      );
      await page.getByRole('menuitem', { name: /Preview here/ }).click();
      const dialog = page.getByRole('dialog', { name: `Preview: ${FIRST}` });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('radio', { name: 'Reader' }).dispatchEvent('click');
      await expect(page.locator('ui-reader p').first()).toBeVisible();
      const head = dialog.locator('header');
      const centres: number[] = [];
      for (const item of await head.locator('button, [role="radiogroup"], h1').all()) {
        const box = await item.boundingBox();
        if (box !== null && box.width > 0) {
          centres.push(Math.round((box.y + box.height / 2) / ROW_TOLERANCE));
        }
      }
      expect(new Set(centres).size).toBe(rows);
      for (const name of ['Site', 'Reader']) {
        const whole = await head
          .getByText(name, { exact: true })
          .first()
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
        expect(whole, name).toBe(true);
      }
      const close = await head.getByRole('button', { name: 'Close preview' }).boundingBox();
      const back = await head.getByRole('button', { name: 'Previous link' }).boundingBox();
      expect(Math.abs((close?.y ?? 0) - (back?.y ?? 99))).toBeLessThan(ROW_TOLERANCE);
    });
  }
});

// Screenshots of the head at several panel widths, both themes (`PREVIEW_TOOLBAR_SHOTS=<dir>`).
for (const colorScheme of Object.values(COLOR_SCHEME)) {
  test.describe(`preview head screenshots, ${colorScheme}`, () => {
    test.skip(!SHOTS, 'only with PREVIEW_TOOLBAR_SHOTS');
    test.use({ colorScheme });

    test('takes the head at 5 widths', async ({ page }) => {
      const panel = await openPanel(page);
      for (const target of [76, 62, 52, 40, 30]) {
        const rem = await resizePanel(page, panel, target);
        await panel.getByRole('toolbar', { name: 'Preview actions' }).screenshot({
          path: `${SHOTS}/${colorScheme}-${String(Math.round(rem)).padStart(2, '0')}rem.png`,
        });
      }
    });
  });
}
