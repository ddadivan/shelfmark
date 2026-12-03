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

/**
 * Presses on `source`, moves in small steps (the CDK needs a few moves to start) and ends on
 * `target`, at `fraction` of its height (0 top, 0.5 the middle, 1 the bottom).
 */
async function dragTo(page: Page, source: Locator, target: Locator, fraction = 0.5): Promise<void> {
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) {
    throw new Error('drag source or target is not visible');
  }
  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  const endX = to.x + to.width / 2;
  const endY = to.y + to.height * fraction;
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

  const centreX = async (locator: Locator) => {
    const box = await locator.boundingBox();
    return box ? box.x + box.width / 2 : 0;
  };

  /** The folder tree (the one with folder rows; the dragged row itself is hidden while it drags). */
  const folderTree = (page: Page) =>
    page.locator('ui-tree').filter({ has: page.locator('.ui-tree__row--folder') });

  /** The folder rows that are on screen, in order: name and level. */
  const folderRows = (page: Page) =>
    folderTree(page)
      .locator('.ui-tree__row--folder')
      .evaluateAll((rows) =>
        rows
          .filter((row) => !row.closest('.ui-tree__children:not(.is-open)'))
          .map((row) => ({
            name: row.querySelector('.ui-tree__name')?.textContent?.trim() ?? '',
            level: row.getAttribute('aria-level') ?? '',
          })),
      );

  /** The reorder line while a row is dragged: shown or not, its top (viewport) and indent from the tree. */
  const dropLine = (page: Page) =>
    folderTree(page)
      .locator(':scope > ul.ui-tree__list')
      .evaluate((list) => {
        const box = list.getBoundingClientRect();
        const view = list.ownerDocument.defaultView;
        const style = view?.getComputedStyle(list);
        const top = Number.parseFloat(style?.getPropertyValue('--ui-drop-line-top') ?? '');
        const left = Number.parseFloat(style?.getPropertyValue('--ui-drop-line-left') ?? '');
        const after = view?.getComputedStyle(list, '::after');
        return {
          shown: list.classList.contains('ui-drop-line--shown') && after?.content !== 'none',
          top: box.top + top,
          left: box.left + left,
          treeLeft: box.left,
        };
      });

  /** Waits until the line is shown (or gone) after the last pointer move, then reads it. */
  async function lineWhen(page: Page, shown: boolean) {
    await expect.poll(async () => (await dropLine(page)).shown).toBe(shown);
    return dropLine(page);
  }

  /** Reading > Angular, Archive and Notes at the top; Notes moved into Reading (after Angular). */
  async function seedNested(page: Page): Promise<void> {
    await createFolder(page, 'Archive');
    await createFolder(page, 'Notes');
    await dragTo(page, treeRow(page, 'Notes'), treeRow(page, READING));
    await page.mouse.up();
    await expect(treeRow(page, 'Notes')).toHaveAttribute('aria-level', '2');
    await page.mouse.move(0, 0);
    await expect
      .poll(() => folderRows(page))
      .toEqual([
        { name: READING, level: '1' },
        { name: ANGULAR, level: '2' },
        { name: 'Notes', level: '2' },
        { name: 'Archive', level: '1' },
      ]);
  }

  test('a top-level folder dropped between two children of an open folder lands there, with the line indented', async ({
    page,
  }) => {
    await seedNested(page);
    await createFolder(page, 'Extra');
    await page.mouse.move(0, 0);
    // Creating a folder re-draws the tree with "Reading" closed: open it again.
    if ((await treeRow(page, READING).getAttribute('aria-expanded')) === 'false') {
      await treeRow(page, READING).locator('.ui-tree__twist').first().click();
    }
    const angular = (await treeRow(page, ANGULAR).boundingBox())!;

    await dragTo(page, treeRow(page, 'Extra'), treeRow(page, ANGULAR), 0.9);
    const line = await lineWhen(page, true);
    // In the gap under Angular, one level in (the level-2 start), and no "into" highlight.
    expect(Math.abs(line.top - (angular.y + angular.height))).toBeLessThan(4);
    // Under the glyph of Angular (level 2), not just a few pixels right of the top level.
    const angularGlyph = (await treeRow(page, ANGULAR).locator('.ui-tree__folder').boundingBox())!;
    expect(Math.abs(line.left - angularGlyph.x)).toBeLessThan(2);
    await expect(page.locator('.ui-tree__row--drop')).toHaveCount(0);
    await page.mouse.up();

    await expect(treeRow(page, 'Extra')).toHaveAttribute('aria-level', '2');
    await expect
      .poll(async () => (await folderRows(page)).slice(0, 4))
      .toEqual([
        { name: READING, level: '1' },
        { name: ANGULAR, level: '2' },
        { name: 'Extra', level: '2' },
        { name: 'Notes', level: '2' },
      ]);
    await expect(page.getByRole('status').filter({ hasText: 'Couldn' })).toHaveCount(0);
  });

  test('a child dragged out lands next to a top-level folder, with the line at the top level', async ({
    page,
  }) => {
    await seedNested(page);

    await dragTo(page, treeRow(page, ANGULAR), treeRow(page, 'Archive'), 0.9);
    const line = await lineWhen(page, true);
    // The line starts under the folder glyph of the row it sits next to (Archive, top level).
    const archiveGlyph = (await treeRow(page, 'Archive')
      .locator('.ui-tree__folder')
      .boundingBox())!;
    expect(Math.abs(line.left - archiveGlyph.x)).toBeLessThan(2);
    await expect(page.locator('.ui-tree__row--drop')).toHaveCount(0);
    await page.mouse.up();

    await expect(treeRow(page, ANGULAR)).toHaveAttribute('aria-level', '1');
    await expect
      .poll(() => folderRows(page))
      .toEqual([
        { name: READING, level: '1' },
        { name: 'Notes', level: '2' },
        { name: 'Archive', level: '1' },
        { name: ANGULAR, level: '1' },
      ]);
  });

  test('the bottom of an open folder puts the dragged folder first among its children', async ({
    page,
  }) => {
    await seedNested(page);

    await dragTo(page, treeRow(page, 'Archive'), treeRow(page, READING), 0.9);
    const line = await lineWhen(page, true);
    const glyph = (await treeRow(page, ANGULAR).locator('.ui-tree__folder').boundingBox())!;
    expect(Math.abs(line.left - glyph.x)).toBeLessThan(2);
    await page.mouse.up();

    await expect
      .poll(() => folderRows(page))
      .toEqual([
        { name: READING, level: '1' },
        { name: 'Archive', level: '2' },
        { name: ANGULAR, level: '2' },
        { name: 'Notes', level: '2' },
      ]);
  });

  test('a folder reorders among its siblings up and down, the line and the highlight never together', async ({
    page,
  }) => {
    await createFolder(page, 'Archive');
    await createFolder(page, 'Notes');
    await page.mouse.move(0, 0);

    // Up: to the top edge of the first row.
    await dragTo(page, treeRow(page, 'Notes'), treeRow(page, READING), 0.1);
    await lineWhen(page, true);
    await expect(page.locator('.ui-tree__row--drop')).toHaveCount(0);
    await page.mouse.up();
    await expect
      .poll(async () => (await folderRows(page)).map((row) => row.name))
      .toEqual(['Notes', READING, ANGULAR, 'Archive']);

    // Down: past the last row's lower edge.
    await dragTo(page, treeRow(page, 'Notes'), treeRow(page, 'Archive'), 0.9);
    await lineWhen(page, true);
    await page.mouse.up();
    await expect
      .poll(async () => (await folderRows(page)).map((row) => row.name))
      .toEqual([READING, ANGULAR, 'Archive', 'Notes']);

    // The middle of a row nests: the highlight shows and the line does not.
    await dragTo(page, treeRow(page, 'Notes'), treeRow(page, 'Archive'), 0.5);
    await expect(treeRow(page, 'Archive')).toHaveClass(/ui-tree__row--drop/);
    await lineWhen(page, false);
    await page.mouse.up();
  });

  test("a drop in the row's own place changes nothing and shows no line", async ({ page }) => {
    await createFolder(page, 'Archive');
    await page.mouse.move(0, 0);
    const before = await folderRows(page);

    // Reading sits right before Archive: the top of Archive is Reading's own place.
    await dragTo(page, treeRow(page, READING), treeRow(page, 'Archive'), 0.1);
    // The drag runs (its ghost is in the tree) and nothing is marked.
    await expect(page.locator('.cdk-drag-placeholder')).toBeVisible();
    await page.mouse.move(
      await centreX(treeRow(page, 'Archive')),
      (await treeRow(page, 'Archive').boundingBox())!.y + 4,
    );
    await lineWhen(page, false);
    await expect(page.locator('.ui-tree__row--drop')).toHaveCount(0);
    await page.mouse.up();

    await expect.poll(() => folderRows(page)).toEqual(before);
    await expect(page.getByRole('status').filter({ hasText: 'Couldn' })).toHaveCount(0);
  });

  test('a folder dragged over All links shows the no-drop cursor, look and toast, and drops nothing', async ({
    page,
  }) => {
    const before = await folderRows(page);
    const allLinks = treeRow(page, 'All links');

    await dragTo(page, treeRow(page, ANGULAR), allLinks);
    await expect(allLinks).toHaveClass(/ui-tree__row--no-drop/);
    await expect(allLinks).toHaveAttribute('aria-disabled', 'true');
    await expect(allLinks).not.toHaveClass(/ui-tree__row--drop(\s|$)/);
    const cursor = await allLinks.evaluate(
      (row) => row.ownerDocument.defaultView?.getComputedStyle(row).cursor,
    );
    expect(cursor).toBe('no-drop');
    // The pointer crossed Unsorted on the way: that row had its own toast, now replaced.
    await expect(
      page.locator('ui-toast').filter({ hasText: "a folder can't go into All links" }),
    ).toHaveCount(1);
    // Only the row under the pointer shows it.
    await expect(page.locator('.ui-tree__row--no-drop')).toHaveCount(1);

    await page.mouse.up();
    await expect(page.locator('.ui-tree__row--no-drop')).toHaveCount(0);
    await expect(treeRow(page, ANGULAR)).toHaveAttribute('aria-level', '2');
    await expect.poll(() => folderRows(page)).toEqual(before);
  });

  test('the drag preview follows the pointer sideways as well as up and down', async ({ page }) => {
    const angular = (await treeRow(page, ANGULAR).boundingBox())!;
    const startX = angular.x + angular.width / 2;
    const startY = angular.y + angular.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    for (let step = 1; step <= 6; step++) {
      await page.mouse.move(startX, startY + step * 2);
    }
    const preview = page.locator('.cdk-drag-preview');
    await expect(preview).toBeVisible();
    const first = (await preview.boundingBox())!;
    for (let step = 1; step <= 10; step++) {
      await page.mouse.move(startX + step * 20, startY + 12);
    }
    await expect
      .poll(async () => ((await preview.boundingBox())?.x ?? 0) - first.x)
      .toBeGreaterThan(150);
    await page.mouse.up();
    await expect(treeRow(page, ANGULAR)).toHaveAttribute('aria-level', '2');
  });

  /** The cursor of the element under the viewport point. */
  const cursorAt = (page: Page, x: number, y: number) =>
    page.locator('html').evaluate(
      (root, [px, py]) => {
        const element = root.ownerDocument.elementFromPoint(px, py);
        return element ? element.ownerDocument.defaultView?.getComputedStyle(element).cursor : null;
      },
      [x, y],
    );

  test('a folder dragged into the main area shows the no-drop cursor and toast, drops nothing, and a folder row is valid again', async ({
    page,
  }) => {
    const before = await folderRows(page);
    // Straight out to the right, so no fixed row (with its own toast) is crossed on the way.
    const angular = (await treeRow(page, ANGULAR).boundingBox())!;
    const startX = angular.x + angular.width / 2;
    const y = angular.y + angular.height / 2;
    const x = 700;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(startX, y + 8, { steps: 4 });
    await page.mouse.move(x, y, { steps: 12 });
    await expect(
      page.locator('ui-toast').filter({ hasText: 'drop a folder on another folder' }),
    ).toHaveCount(1);
    await expect.poll(() => cursorAt(page, x, y)).toBe('no-drop');
    // Elsewhere on the page, the toast is not shown again and the cursor stays.
    await page.mouse.move(x + 200, y + 150, { steps: 4 });
    expect(await cursorAt(page, x + 200, y + 150)).toBe('no-drop');
    await expect(page.locator('ui-toast').filter({ hasText: 'another folder' })).toHaveCount(1);

    // Back onto a valid place: the normal cursor and the drop line.
    const reading = (await treeRow(page, READING).boundingBox())!;
    const rx = reading.x + reading.width / 2;
    // The top edge of Reading: Angular would land before it, at the top level (the drop line).
    const ry = reading.y + reading.height * 0.1;
    await page.mouse.move(rx, ry, { steps: 8 });
    await lineWhen(page, true);
    await expect(page.locator('.ui-tree__row--no-drop')).toHaveCount(0);
    expect(await cursorAt(page, rx, ry)).not.toBe('no-drop');
    await expect(page.locator('html')).not.toHaveClass(/folder-drag-no-drop/);

    // Out again and release: nothing changes.
    await page.mouse.move(x, y, { steps: 8 });
    await expect.poll(() => cursorAt(page, x, y)).toBe('no-drop');
    await page.mouse.up();
    await expect(page.locator('html')).not.toHaveClass(/folder-drag-no-drop/);
    await expect(treeRow(page, ANGULAR)).toHaveAttribute('aria-level', '2');
    await expect.poll(() => folderRows(page)).toEqual(before);
  });
});
