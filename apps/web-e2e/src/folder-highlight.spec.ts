import { type Locator, type Page } from '@playwright/test';
import { E2E_TAG } from './models/e2e-tag.const';
import { MOCK_FIXTURE } from './models/mock-fixture.const';
import { pickFolderMenuItem } from './support/a11y-flows';
import { seedSession } from './support/mock-session';
import { isCompact, openSidebar } from './support/sidebar';
import { expect, test } from './support/test';

const READING = MOCK_FIXTURE.readingName;
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

// "Highlight with background" in a folder's style dialog (#440): a soft tint of the folder colour on
// its sidebar row (also when not open) and the tinted header block on its page. The folder styles
// live in the page (mock API), so each test styles the folder from the sidebar menu.
test.describe('per-folder highlight (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test.beforeEach(async ({ page }) => {
    await seedSession(page);
  });

  /** Colours Reading clay and sets the highlight switch. */
  async function styleReading(page: Page, highlighted: boolean): Promise<void> {
    await page.goto('/links');
    await expect(page.locator('ui-card').first()).toBeVisible();
    await pickFolderMenuItem(page, READING, 'Folder settings…');
    const dialog = page.getByRole('dialog', { name: 'Folder settings' });
    await dialog
      .locator('label.ui-choice', { has: page.getByLabel('Clay', { exact: true }) })
      .click();
    const toggle = dialog.getByRole('switch', { name: 'Highlight with background' });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    if (highlighted) {
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-checked', 'true');
    }
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    await openSidebar(page);
  }

  const row = (page: Page): Locator =>
    page.getByRole('treeitem', { name: new RegExp(`^${READING}\\b`) });

  const look = (target: Locator) =>
    target.evaluate((element) => {
      const style = element.ownerDocument.defaultView?.getComputedStyle(element);
      return { background: style?.backgroundColor ?? '', weight: style?.fontWeight ?? '' };
    });

  test(
    'a highlighted folder row has a background even when it is not open',
    { tag: E2E_TAG.Phone },
    async ({ page }) => {
      await styleReading(page, true);
      await expect(row(page)).toHaveAttribute('data-ui-folder-highlight', '');
      expect((await look(row(page))).background).not.toBe(TRANSPARENT);
    },
  );

  test('a coloured folder that is not highlighted stays plain', async ({ page }) => {
    await styleReading(page, false);
    await expect(row(page)).toHaveAttribute('data-ui-folder-colour', '');
    await expect(row(page)).not.toHaveAttribute('data-ui-folder-highlight', /.*/);
    expect((await look(row(page))).background).toBe(TRANSPARENT);
  });

  test('hover is a stronger tint of its own colour, and the open row is stronger and bolder', async ({
    page,
  }) => {
    await styleReading(page, true);
    const rest = await look(row(page));

    if (!isCompact(page)) {
      await row(page).hover();
      // The transition is short; wait for the colour to settle on something other than the rest.
      await expect.poll(async () => (await look(row(page))).background).not.toBe(rest.background);
      const hovered = (await look(row(page))).background;
      expect(hovered).not.toBe(TRANSPARENT);
      // Not the grey hover of a plain row: a plain row's hover has no colour of the folder.
      const plain = page.getByRole('treeitem', { name: /^Unsorted\b/ });
      await plain.hover();
      await expect.poll(async () => (await look(plain)).background).not.toBe(hovered);
    }

    await row(page).click();
    await expect(page).toHaveURL(`/folders/${MOCK_FIXTURE.readingId}`);
    await expect(row(page)).toHaveAttribute('aria-current', /.+/);
    await page.mouse.move(0, 0);
    const open = await look(row(page));
    expect(open.background).not.toBe(rest.background);
    expect(open.background).not.toBe(TRANSPARENT);
    expect(Number(open.weight)).toBeGreaterThan(Number(rest.weight));

    // The open row is marked by a 3px bar in the folder ink, no outline (author, Dec 3).
    const mark = await row(page).evaluate((element) => {
      const view = element.ownerDocument.defaultView;
      const bar = view?.getComputedStyle(element, '::before');
      const own = view?.getComputedStyle(element);
      const folder = element.querySelector('.ui-tree__folder');
      return {
        width: bar?.width,
        left: bar?.insetInlineStart,
        colour: bar?.backgroundColor,
        ink: folder ? view?.getComputedStyle(folder).color : undefined,
        outline: own?.outlineStyle,
        count: own
          ? view?.getComputedStyle(element.querySelector('.ui-tree__count') ?? element).color
          : '',
        text: own?.color,
      };
    });
    expect(mark.width).toBe('3px');
    expect(mark.colour).toBe(mark.ink);
    expect(mark.outline).toBe('none');
    expect(mark.count).toBe(mark.text);

    // A nav row (Unsorted) fills when open but has no bar (author, Dec 3).
    const nav = page.getByRole('treeitem', { name: /^Unsorted\b/ });
    await nav.click();
    await expect(nav).toHaveAttribute('aria-current', /.+/);
    const navBar = await nav.evaluate(
      (element) => element.ownerDocument.defaultView?.getComputedStyle(element, '::before').content,
    );
    expect(navBar === 'none' || navBar === 'normal').toBe(true);
  });

  test(
    'a folder page has the plain title block until the folder is highlighted',
    { tag: E2E_TAG.Phone },
    async ({ page }) => {
      await styleReading(page, false);
      await row(page).click();
      await expect(page).toHaveURL(`/folders/${MOCK_FIXTURE.readingId}`);
      await expect(page.getByRole('heading', { level: 1, name: READING })).toBeVisible();
      await expect(page.locator('ui-folder-banner')).toHaveCount(0);
    },
  );

  test(
    'a highlighted folder page keeps the plain title block: the highlight colours only the row',
    { tag: E2E_TAG.Phone },
    async ({ page }) => {
      // Shelf 04-organise: the tinted header block is gone.
      await styleReading(page, true);
      await row(page).click();
      await expect(page).toHaveURL(`/folders/${MOCK_FIXTURE.readingId}`);
      await expect(page.getByRole('heading', { level: 1, name: READING })).toBeVisible();
      await expect(page.locator('ui-folder-banner')).toHaveCount(0);
    },
  );
  test('a highlighted folder row shows the drop state over its tint while a card is dragged over it', async ({
    page,
  }) => {
    test.skip(isCompact(page), 'phones have no sidebar to drop on');
    await styleReading(page, true);
    const tint = (await look(row(page))).background;
    const card = page.locator('li.library__item').first();
    const from = await card.boundingBox();
    const to = await row(page).boundingBox();
    if (!from || !to) {
      throw new Error('drag source or target is not visible');
    }
    await page.mouse.move(from.x + from.width / 2, from.y + 24);
    await page.mouse.down();
    for (let step = 1; step <= 10; step++) {
      await page.mouse.move(
        from.x + from.width / 2 + ((to.x + to.width / 2 - from.x - from.width / 2) * step) / 10,
        from.y + 24 + ((to.y + to.height / 2 - from.y - 24) * step) / 10,
      );
    }
    await expect(row(page)).toHaveClass(/ui-tree__row--drop/);
    const drop = await row(page).evaluate((element) => {
      const style = element.ownerDocument.defaultView?.getComputedStyle(element);
      return { background: style?.backgroundColor ?? '', shadow: style?.boxShadow ?? '' };
    });
    // The neutral drop fill and the ring, not the folder's tint.
    expect(drop.background).not.toBe(tint);
    expect(drop.background).not.toBe(TRANSPARENT);
    expect(drop.shadow).toContain('inset');
    expect(drop.shadow).toContain('0px 0px 0px 2px');
    await page.mouse.up();
  });
});
