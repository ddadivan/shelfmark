import { type Locator } from '@playwright/test';
import { expect, test } from './support/test';
import { openFeed, pickFolderMenuItem } from './support/a11y-flows';
import { switchView } from './support/library-toolbar';
import { seedSession } from './support/mock-session';
import { openSearchDialog, searchDialogStart } from './support/search-button';
import { isCompact } from './support/sidebar';

// Every list shares the sidebar tree's hover: one highlight (`uiFluidHover`) that glides from row
// to row under the mouse, not a fade per row. A few representative lists stand for all of them.

const HIGHLIGHT = '.ui-fluid-hover__highlight';

/** Where the container's highlight is now (its transform and size). */
async function placement(container: Locator): Promise<string> {
  return container.locator(`:scope > ${HIGHLIGHT}`).evaluate((element) => {
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    return `${style?.transform ?? ''}|${style?.opacity ?? ''}`;
  });
}

/**
 * The container is a gliding list, and hovering two of its rows in turn moves the one highlight
 * (the second row gets a different transform; the first row's own background stays clear).
 */
async function expectGlide(container: Locator, rows: Locator): Promise<void> {
  await expect(container.first()).toHaveClass(/ui-fluid-hover--on/);
  const [first, second] = [rows.nth(0), rows.nth(1)];
  await first.scrollIntoViewIfNeeded();
  await first.hover();
  const firstPlace = await placement(container.first());
  await expect.poll(() => placement(container.first())).toMatch(/\|1$/);
  await second.scrollIntoViewIfNeeded();
  await second.hover();
  await expect.poll(() => placement(container.first())).not.toBe(firstPlace);
  // The row paints no hover of its own: the highlight is the only one.
  const own = await second.evaluate((element) => {
    const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
    return computed?.backgroundColor ?? '';
  });
  expect(own).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
}

test.describe('fluid hover on lists (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');
  test.skip(({ isMobile }) => isMobile, 'the highlight is for a mouse');

  test.beforeEach(async ({ page }) => {
    await seedSession(page);
  });

  test('sidebar Pinned rows glide', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no sidebar');
    await page.goto('/links');
    await pickFolderMenuItem(page, 'Reading', 'Pin to sidebar');
    // Reading's children: the twisty opens it without choosing the row.
    await page
      .getByRole('treeitem', { name: /^Reading\b/ })
      .locator('.ui-tree__twist')
      .first()
      .click();
    await pickFolderMenuItem(page, 'Angular', 'Pin to sidebar');
    await expectGlide(
      page.locator('.pinned__clip'),
      page.locator('app-sidebar-pinned .pinned__item'),
    );
  });

  test('sidebar footer rows (Data & help, Trash) share one highlight', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no sidebar');
    await page.goto('/links');
    const footer = page.locator('.sidebar__footer');
    await expectGlide(footer, footer.locator('.ui-tree__row'));
    // The trees inside leave the rows to the footer: only its highlight is shown.
    await expect(footer.locator(`${HIGHLIGHT}--shown`)).toHaveCount(1);
  });

  test('sidebar Tags rows glide', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no sidebar');
    await page.goto('/links');
    const toggle = page.getByRole('button', { name: 'Show or hide tags' });
    await expect(toggle).toBeVisible();
    if ((await toggle.getAttribute('aria-expanded')) === 'false') {
      await toggle.click();
    }
    await expect(page.locator('.tags__clip ui-chip.ui-chip--nav').nth(1)).toBeVisible();
    await expectGlide(
      page.locator('.tags__clip'),
      page.locator('.tags__clip ui-chip.ui-chip--nav'),
    );
  });

  test('library List rows glide', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no hover');
    await openFeed(page);
    await switchView(page, 'List');
    await expectGlide(page.locator('.library__scroll'), page.locator('ui-list-item'));
  });

  test('library Headlines rows glide on their panel', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no hover');
    await openFeed(page);
    await switchView(page, 'Headlines');
    await expectGlide(page.locator('ul.library__rows--headlines'), page.locator('ui-list-item'));
  });

  test('Recently opened rows glide on their day panel', async ({ page }) => {
    await page.goto('/recent');
    await expectGlide(
      page.locator('.ui-history-group__list'),
      page.locator('.ui-history-group__list').first().locator('ui-history-row'),
    );
  });

  test('the View menu switch rows glide', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no hover');
    await page.goto('/links');
    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expectGlide(page.locator('.ui-view-menu__surface'), page.locator('.ui-view-menu__row'));
  });

  test('the Highlights page rows glide', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no hover');
    await page.goto('/highlights?sort=newest');
    await expectGlide(page.locator('.highlights__panel'), page.locator('.highlights__panel > li'));
  });

  test('the Highlights groups glide on their panel, over the rows that opened last', async ({
    page,
  }) => {
    test.skip(isCompact(page), 'phones have no hover');
    await page.goto('/highlights');
    await expectGlide(
      page.locator('.hl-group__rows').first(),
      page.locator('.hl-group__rows').first().locator('.hl-group__item'),
    );
  });

  test('search results glide', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no hover');
    await page.goto(searchDialogStart(page));
    const dialog = await openSearchDialog(page);
    await dialog.getByRole('combobox').fill('a');
    const options = dialog.getByRole('option');
    await expect(options.nth(1)).toBeVisible();
    // The results settle (the rows are replaced while the search is busy).
    await expect(dialog.locator('.ui-command-list__list')).not.toHaveAttribute('aria-busy', 'true');
    await expectGlide(dialog.locator('.ui-command-list__list'), options);
  });
});
