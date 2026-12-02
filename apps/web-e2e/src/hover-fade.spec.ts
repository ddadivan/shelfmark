import { type Locator } from '@playwright/test';
import { expect, test } from './support/test';
import { pickFolderMenuItem } from './support/a11y-flows';
import { seedSession } from './support/mock-session';
import { isCompact } from './support/sidebar';

// Every interactive row fades its hover background (`--duration-fast`, `background-color`): the
// shared `hover-fade` rule of libs/ui. A few representative rows stand for all of them.
async function expectFade(row: Locator): Promise<void> {
  await expect(row).toBeVisible();
  const style = await row.evaluate((element) => {
    const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
    return {
      property: computed?.transitionProperty ?? '',
      duration: computed?.transitionDuration ?? '0s',
    };
  });
  expect(style.property).toMatch(/background-color|all/);
  expect(parseFloat(style.duration)).toBeGreaterThan(0);
}

test.describe('hover fade (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test.beforeEach(async ({ page }) => {
    await seedSession(page);
  });

  test('sidebar rows (folders, Pinned) fade their hover', async ({ page }) => {
    test.skip(isCompact(page), 'phones have no sidebar');
    await page.goto('/links');
    await expectFade(page.getByRole('treeitem', { name: /^Reading\b/ }));
    await pickFolderMenuItem(page, 'Reading', 'Pin to sidebar');
    await expectFade(page.locator('app-sidebar-pinned .pinned__item').first());
  });

  test('Recently opened rows fade their hover', async ({ page }) => {
    await page.goto('/recent');
    await expectFade(page.locator('ui-history-row').first());
  });

  test('the View menu switch rows fade their hover', async ({ page }) => {
    await page.goto('/links');
    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expectFade(page.locator('.ui-view-menu__row').first());
  });
});
