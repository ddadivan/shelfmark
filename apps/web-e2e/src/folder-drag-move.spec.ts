import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { seedSession } from './support/mock-session';
import { isCompact } from './support/sidebar';

// Mirror MOCK_NAME.FolderReading / FolderAngular (libs/shared/contracts): "Angular" is a subfolder
// of "Reading"; the e2e project cannot import from the contracts.
const READING = 'Reading';
const ANGULAR = 'Angular';

const treeRow = (page: Page, name: string) =>
  page.getByRole('treeitem', { name: new RegExp(`^${name}\\b`) });

async function createFolder(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New folder' }).click();
  const dialog = page.getByRole('dialog', { name: 'New folder' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('button', { name: 'Create folder' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page.locator('ui-toast')).toHaveCount(0);
}

/** Presses on `source`, moves in small steps (the CDK needs a few moves to start) and ends on `target`. */
async function dragTo(page: Page, source: Locator, target: Locator): Promise<void> {
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) {
    throw new Error('drag source or target is not visible');
  }
  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  const endX = to.x + to.width / 2;
  const endY = to.y + to.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(
      startX + ((endX - startX) * step) / 12,
      startY + ((endY - startY) * step) / 12,
    );
  }
}

test.describe('drag a folder into another folder (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test.beforeEach(async ({ page }) => {
    test.skip(isCompact(page), 'phones have no sidebar; "Move to…" is the way there');
    await seedSession(page);
    await page.goto('/links');
    await expect(treeRow(page, READING)).toBeVisible();
    // Open "Reading" with its twisty (it toggles without choosing the row).
    await treeRow(page, READING).locator('.ui-tree__twist').first().click();
    await expect(treeRow(page, ANGULAR)).toBeVisible();
  });

  test('a nested folder dropped on another folder moves into it, and onto the heading to the top level', async ({
    page,
  }) => {
    await createFolder(page, 'Archive');
    await expect(treeRow(page, ANGULAR)).toHaveAttribute('aria-level', '2');

    await dragTo(page, treeRow(page, ANGULAR), treeRow(page, 'Archive'));
    await expect(treeRow(page, 'Archive')).toHaveClass(/ui-tree__row--drop/);
    await page.mouse.up();

    const archive = page.locator('li.ui-tree__item').filter({ has: treeRow(page, 'Archive') });
    // "Archive" opened to show what it took.
    await expect(treeRow(page, 'Archive')).toHaveAttribute('aria-expanded', 'true');
    await expect(
      archive.locator('.ui-tree__children .ui-tree__row', { hasText: ANGULAR }),
    ).toHaveCount(1);
    await expect(
      page
        .locator('li.ui-tree__item')
        .filter({ has: treeRow(page, READING) })
        .locator('.ui-tree__children .ui-tree__row', { hasText: ANGULAR }),
    ).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Couldn' })).toHaveCount(0);

    // Back to the top level: onto the "Folders" heading.
    const heading = page.locator('.sidebar__section-header');
    await dragTo(page, treeRow(page, ANGULAR), heading);
    await expect(heading).toHaveAttribute('data-ui-tree-top-drop-active', '');
    await page.mouse.up();
    await expect(treeRow(page, ANGULAR)).toHaveAttribute('aria-level', '1');
  });

  test('a folder dropped on a collapsed folder moves into it', async ({ page }) => {
    await createFolder(page, 'Archive');
    // Close "Reading": it is collapsed now and has a child.
    await treeRow(page, READING).locator('.ui-tree__twist').first().click();
    await expect(treeRow(page, ANGULAR)).toBeHidden();
    await expect(treeRow(page, READING)).toHaveAttribute('aria-expanded', 'false');

    await dragTo(page, treeRow(page, 'Archive'), treeRow(page, READING));
    await expect(treeRow(page, READING)).toHaveClass(/ui-tree__row--drop/);
    await page.mouse.up();

    const reading = page.locator('li.ui-tree__item').filter({ has: treeRow(page, READING) });
    await expect(
      reading.locator('.ui-tree__children .ui-tree__row', { hasText: 'Archive' }),
    ).toHaveCount(1);
    await expect(treeRow(page, 'Archive')).toHaveAttribute('aria-level', '2');
  });

  test('a collapsed folder opens after a short rest under a dragged folder', async ({ page }) => {
    await createFolder(page, 'Archive');
    await treeRow(page, READING).locator('.ui-tree__twist').first().click();
    await expect(treeRow(page, READING)).toHaveAttribute('aria-expanded', 'false');

    await dragTo(page, treeRow(page, 'Archive'), treeRow(page, READING));
    await expect(treeRow(page, READING)).toHaveAttribute('aria-expanded', 'true');
    await expect(treeRow(page, ANGULAR)).toBeVisible();
    await page.mouse.up();
  });
});
