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

  test('sidebar rows (folders, Pinned, Tags) share one gliding highlight', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no sidebar');
    await page.goto('/links');
    await pickFolderMenuItem(page, 'Reading', 'Pin to sidebar');
    const scroll = page.locator('.sidebar__scroll');
    const pinned = page.locator('app-sidebar-pinned .pinned__item').first();
    await expect(pinned).toBeVisible();
    await expect(scroll).toHaveClass(/ui-fluid-hover--on/);
    // From a tree row to a Pinned row: the one highlight of the sidebar moves, no second one.
    await page.locator('.ui-tree__row').first().hover();
    const onTree = await placement(scroll);
    await pinned.hover();
    await expect.poll(() => placement(scroll)).not.toBe(onTree);
    await expect(scroll.locator(`${HIGHLIGHT}--shown`)).toHaveCount(1);
    const own = await pinned.evaluate((element) => {
      const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
      return computed?.backgroundColor ?? '';
    });
    expect(own).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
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

  test('Recently opened rows glide across the day groups', async ({ page }) => {
    await page.goto('/recent');
    await expectGlide(page.locator('.recent-history__groups'), page.locator('ui-history-row'));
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

  test('search results glide', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no hover');
    await page.goto(searchDialogStart(page));
    const dialog = await openSearchDialog(page);
    await dialog.getByRole('combobox').fill('a');
    const options = dialog.getByRole('option');
    await expect(options.nth(1)).toBeVisible();
    await expectGlide(dialog.locator('.ui-command-list__list'), options);
  });
});
