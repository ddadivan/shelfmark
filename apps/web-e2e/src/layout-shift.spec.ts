import { observeLayoutShifts, takeLayoutShifts } from './support/layout-shift-observer';
import { settled } from './support/settled';
import { expect, test } from './support/test';
import { seedSession } from './support/mock-session';
import { openSidebar, viewEntry } from './support/sidebar';

// A spec about a loading state or a layout shift needs the mock APIs' real latency (the default of
// `support/test.ts` is a tenth of it).
test.use({ mockLatencyScale: 1 });

// Mirrors MOCK_NAME.FolderReading (apps/web and libs/shared/contracts); the e2e project cannot
// import from them.
const READING = 'Reading';

test.describe('library view switch (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test.beforeEach(async ({ page }) => {
    await seedSession(page);
    // The folder tree opens and closes on a click of its row (user-made, not part of the library
    // page): a shift that only moves nodes inside the sidebar or the drawer does not count.
    await observeLayoutShifts(page, { ignoreWithin: 'app-sidebar, app-mobile-nav, .ui-drawer' });
  });

  // The suite runs with reduced motion; the same walk with motion on keeps the enter animations
  // (a card landing, a view fading in) covered: `settled` waits for them before the shifts are read.
  for (const motion of ['reduce', 'no-preference'] as const) {
    test.describe(`reduced motion: ${motion === 'reduce'}`, () => {
      test.use({ reducedMotion: motion });

      test('moves nothing when switching between all links, unsorted and favorites', async ({
        page,
      }) => {
        await page.goto('/links');
        await expect(page.locator('app-link-card').first()).toBeVisible({ timeout: 15_000 });
        await settled(page);
        // Whatever moved while the first page and the sidebar loaded is not what is measured.
        await takeLayoutShifts(page);

        const views: Array<[row: string, title: string]> = [
          ['Unsorted', 'Unsorted'],
          ['Favorites', 'Favorites'],
          // A folder page is left out: its breadcrumb trail pushes the title down on purpose (Shelf).
          ['All links', 'All links'],
          ['Unsorted', 'Unsorted'],
        ];
        for (const [row, title] of views) {
          await openSidebar(page);
          await (
            row === READING
              ? page.getByRole('treeitem', { name: new RegExp(`^${row}\\b`) })
              : viewEntry(page, row)
          ).click();
          await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
          await expect(page.locator('ui-skeleton')).toHaveCount(0);
          await expect(page.locator('app-link-card').first()).toBeVisible();
          // Late shifts (fonts, the count, the enter animations) are in once the page has settled.
          await settled(page);
        }

        const moved = (await takeLayoutShifts(page)).filter((shift) => shift.inPage);
        expect(moved).toEqual([]);
      });
    });
  }

  test('keeps a gap under the top bar, and a folder title sits under its breadcrumb trail', async ({
    page,
  }) => {
    test.skip(
      (page.viewportSize()?.width ?? 0) < 1024,
      'the mobile shell (below 64em) has no top bar; its pages carry their own title',
    );
    const top = (selector: string) =>
      page.locator(selector).evaluate((element) => element.getBoundingClientRect());

    await page.goto('/links');
    await expect(page.locator('app-link-card').first()).toBeVisible();
    const pill = await top('app-header-search');
    const titleAll = await top('.library__title');
    await expect(page.locator('.library__crumbs')).toHaveCount(0);

    await openSidebar(page);
    await page.getByRole('treeitem', { name: new RegExp(`^${READING}\\b`) }).click();
    await expect(page.getByRole('heading', { level: 1, name: READING })).toBeVisible();
    const crumbs = await top('.library__crumbs');
    const titleFolder = await top('.library__title');

    expect(crumbs.top - pill.bottom).toBeGreaterThanOrEqual(16);
    // Shelf: a page without a trail has its title 24px under the header; a folder keeps room for
    // the trail, so its title sits right under the trail and never overlaps it.
    expect(titleAll.top - pill.bottom).toBeGreaterThanOrEqual(16);
    expect(titleFolder.top).toBeGreaterThanOrEqual(crumbs.bottom);
  });
});
