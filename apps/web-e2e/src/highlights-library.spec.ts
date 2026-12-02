import { type BrowserContext, type Page } from '@playwright/test';
import { E2E_TAG } from './models/e2e-tag.const';
import { openFeed } from './support/a11y-flows';
import { filterButton } from './support/library-toolbar';
import { seedSession } from './support/mock-session';
import { openSearchDialog, SEARCH_FIELD_NAME, searchDialogStart } from './support/search-button';
import { isCompact, isPhone } from './support/sidebar';
import { expect, test } from './support/test';

// Reader next, "hl-library-web": highlights on cards, the Has highlights filter, the Highlights
// page, "In your highlights" in Search and "From your highlights" in Revisit. The mock library
// (MockHighlightsData) gives several readable links highlights, a few of them older than a month.

/** Third-party pages never leave the test machine (as in link-reader.spec.ts). */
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

async function openHighlights(page: Page, query = ''): Promise<void> {
  await seedSession(page);
  await page.goto(`/highlights${query}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Highlights' })).toBeVisible();
  await expect(page.locator('app-highlights-group, ui-highlight-card').first()).toBeVisible();
}

test.describe('highlights in the library (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test(
    'a card shows the first highlight with the sage marker, and the count from two',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await openFeed(page);
      const lines = page.locator('app-link-card ui-highlight-line');
      await expect(lines.first()).toBeVisible();
      expect(await lines.count()).toBeGreaterThan(2);
      await expect(lines.first().locator('.ui-highlight-line__text')).not.toBeEmpty();
      // One highlight has no count, a link with several has one.
      await expect(page.locator('app-link-card .ui-highlight-line__count').first()).toBeVisible();
      const clamp = await lines
        .first()
        .locator('.ui-highlight-line__text')
        .evaluate(
          (element) => element.ownerDocument.defaultView?.getComputedStyle(element).webkitLineClamp,
        );
      // Two lines on a card, one on a phone.
      expect(clamp).toBe(isPhone(page) ? '1' : '2');
    },
  );

  test(
    'the View menu switch turns the highlight line off for the feed, kept over a reload',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await openFeed(page);
      const lines = page.locator('app-link-card ui-highlight-line');
      await expect(lines.first()).toBeVisible();
      await page.getByRole('button', { name: 'View', exact: true }).click();
      await page.getByRole('switch', { name: 'Highlights' }).click();
      await page.keyboard.press('Escape');
      await expect(lines).toHaveCount(0);
      await page.reload();
      await expect(page.locator('ui-card').first()).toBeVisible();
      await expect(lines).toHaveCount(0);
      await page.getByRole('button', { name: 'View', exact: true }).click();
      await page.getByRole('switch', { name: 'Highlights' }).click();
      await page.keyboard.press('Escape');
      await expect(lines.first()).toBeVisible();
    },
  );

  test(
    'Has highlights keeps only marked links, shows as a chip and goes away with it',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await openFeed(page);
      await filterButton(page).click();
      const dialog = page.getByRole('dialog', { name: 'Filter' });
      await dialog.getByRole('switch', { name: 'Has highlights' }).click();
      await expect(page).toHaveURL(/[?&]hl=1(&|$)/);
      await page.keyboard.press('Escape');
      const chips = page.getByRole('group', { name: 'Filter' });
      await expect(chips).toContainText('Has highlights');
      const cards = page.locator('app-link-card');
      await expect(cards.first()).toBeVisible();
      const total = await cards.count();
      expect(total).toBeGreaterThan(2);
      expect(total).toBeLessThan(30);
      await expect(page.locator('app-link-card ui-highlight-line')).toHaveCount(total);
      await chips.getByRole('button', { name: 'Remove filter: has highlights' }).click();
      await expect(page).not.toHaveURL(/hl=/);
      await expect(chips).toBeHidden();
    },
  );
});

test.describe('Highlights page (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test(
    'groups by article with the lead count, "+N more", and switches to newest first',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await openHighlights(page);
      await expect(page.getByText(/^\d+ passages you marked in \d+ articles\.$/)).toBeVisible();
      const groups = page.locator('app-highlights-group');
      expect(await groups.count()).toBeGreaterThan(2);
      // A group with more than two highlights offers "+N more" and opens the rest.
      const more = page.getByRole('button', { name: /^\+\d+ more$/ }).first();
      await expect(more).toBeVisible();
      // Found by its title: the button leaves the group once it was used.
      const title = await groups.filter({ has: more }).first().getByRole('heading').innerText();
      const group = groups.filter({ has: page.getByRole('heading', { name: title }) });
      const before = await group.locator('ui-highlight-card').count();
      expect(before).toBe(2);
      await more.click();
      await expect(async () => {
        expect(await group.locator('ui-highlight-card').count()).toBeGreaterThan(2);
      }).toPass();
      await expect(group.getByRole('button', { name: /^\+\d+ more$/ })).toHaveCount(0);

      await page.getByRole('radio', { name: 'Newest first' }).check({ force: true });
      await expect(page).toHaveURL(/[?&]sort=newest/);
      await expect(page.locator('app-highlights-group')).toHaveCount(0);
      await expect(page.locator('ui-highlight-card').first()).toBeVisible();
    },
  );

  test('"+N more" opens the rest by height and a fade, and at once under reduced motion', async ({
    page,
  }) => {
    await seedSession(page);
    // The animation is on the wrapper that is added with the rows: read its name when it appears.
    const opened = async (): Promise<string> => {
      await page.goto('/highlights');
      await expect(page.locator('app-highlights-group').first()).toBeVisible();
      // A string, like the other specs: the e2e project has no DOM types.
      await page.evaluate(`(() => {
        const seen = [];
        window.__reveal = seen;
        new MutationObserver((records) => {
          for (const record of records) {
            record.addedNodes.forEach((node) => {
              if (node instanceof HTMLElement && node.classList.contains('hl-group__reveal')) {
                seen.push(getComputedStyle(node).animationName);
              }
            });
          }
        }).observe(document.body, { childList: true, subtree: true });
      })()`);
      await page
        .getByRole('button', { name: /^\+\d+ more$/ })
        .first()
        .click();
      await expect(page.locator('.hl-group__reveal').first()).toBeAttached();
      return page.evaluate<string>(`String((window.__reveal || [])[0] || '')`);
    };
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await opened()).toContain('ui-disclose-in');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await opened()).toBe('none');
  });

  test('the page has no header search row and its field is the header search field', async ({
    page,
  }) => {
    test.skip(isCompact(page), 'the header row is from 64em');
    await openHighlights(page);
    await expect(page.locator('.shell__header')).toHaveCount(0);
    const field = page.locator('ui-input.highlights__search .ui-field__control');
    const look = await field.evaluate((element) => {
      const style = element.ownerDocument.defaultView?.getComputedStyle(element);
      return { height: style?.minHeight, radius: style?.borderTopLeftRadius };
    });
    expect(look.height).toBe('48px');
    expect(look.radius).toBe('16px');
    // The same box as the header's field on another page.
    await page.goto('/links');
    const header = page.locator('app-header-search .ui-command-list__field');
    const reference = await header.evaluate((element) => {
      const style = element.ownerDocument.defaultView?.getComputedStyle(element);
      return {
        height: style?.minHeight,
        radius: style?.borderTopLeftRadius,
        background: style?.backgroundColor,
      };
    });
    expect(reference.height).toBe(look.height);
    expect(reference.radius).toBe(look.radius);
    await page.goto('/highlights');
    const fill = await page
      .locator('ui-input.highlights__search .ui-field__control')
      .evaluate(
        (element) => element.ownerDocument.defaultView?.getComputedStyle(element).backgroundColor,
      );
    expect(fill).toBe(reference.background);
  });

  test(
    'the search field is named by its label and narrows the passages and notes',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await openHighlights(page);
      const field = page.getByRole('searchbox', { name: 'Search your highlights and notes' });
      const all = await page.locator('app-highlights-group').count();
      await field.fill('zzzqq');
      await expect(page.getByRole('heading', { name: 'No highlights match' })).toBeVisible();
      await expect(page).toHaveURL(/[?&]q=zzzqq/);
      await page.getByRole('button', { name: 'Clear search' }).last().click();
      await expect(page.locator('app-highlights-group')).toHaveCount(all);
    },
  );

  test('a note row has its pencil and every row is inset from the card edge', async ({ page }) => {
    await openHighlights(page);
    const group = page.locator('app-highlights-group').first();
    const icon = group.locator('.ui-highlight-card__note-icon').first();
    await expect(icon).toBeVisible();
    const box = await icon.boundingBox();
    expect(box?.width).toBeCloseTo(16, 0);
    await expect(icon.locator('use[href$="#sm-edit-16"]')).toHaveCount(1);
    // 16px between the card edge and the passage (the board's row padding).
    const card = await group.boundingBox();
    const quote = await group.locator('.ui-highlight-card__quote-button').first().boundingBox();
    expect((quote?.x ?? 0) - (card?.x ?? 0)).toBeGreaterThanOrEqual(16);
  });

  test('the sidebar row Highlights shows the count and opens the page', async ({ page }) => {
    test.skip(isCompact(page), 'the sidebar is inline from 64em');
    await seedSession(page);
    await page.goto('/links');
    const row = page.getByRole('treeitem', { name: /^Highlights/ });
    await expect(row).toContainText(/\d+/);
    await row.click();
    await expect(page).toHaveURL(/\/highlights$/);
    await expect(row).toHaveAttribute('aria-current', 'page');
  });

  test('a passage opens its article in Reader at that place', async ({ page }) => {
    await fakeThirdPartyPages(page.context());
    await openHighlights(page);
    // Not the orphaned demo one (it is in no copy of the text, so it has no place).
    const passage = page
      .locator('.ui-highlight-card__quote-button')
      .filter({ hasNotText: 'earlier copy' })
      .first();
    await passage.click();
    await expect(page).toHaveURL(/\/links\?.*preview=/);
    await expect(page.locator('ui-reader')).toBeVisible();
    // The parameter is used up once the Reader is there.
    await expect(page).not.toHaveURL(/highlight=/);
    await expect(
      page.locator('ui-reader mark.ui-reader-spans__mark--active').first(),
    ).toBeInViewport();
  });
});

test.describe('Search and Revisit (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test(
    '"In your highlights" shows matches bold and underlined, and Show all leads to the page',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await seedSession(page);
      await page.goto('/links?q=the');
      const group = page.getByRole('region', { name: /^In your highlights/ });
      await expect(group).toBeVisible();
      expect(await group.locator('.search-highlights__row').count()).toBeLessThanOrEqual(3);
      const match = group.locator('ui-highlight b.ui-highlight__match').first();
      await expect(match).toBeVisible();
      const style = await match.evaluate((element) => {
        const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
        return { weight: Number(computed?.fontWeight), line: computed?.textDecorationLine };
      });
      expect(style.weight).toBeGreaterThanOrEqual(600);
      expect(style.line).toContain('underline');
      await group.getByRole('link', { name: 'Show all in Highlights' }).click();
      await expect(page).toHaveURL(/\/highlights\?q=the/);
      await expect(page.locator('app-highlights-group').first()).toBeVisible();
    },
  );

  test(
    'the phone search dialog has "In your highlights"; a tap opens Reader at that highlight',
    { tag: E2E_TAG.Phone },
    async ({ page }) => {
      await fakeThirdPartyPages(page.context());
      await seedSession(page);
      await page.goto(searchDialogStart(page));
      const dialog = await openSearchDialog(page);
      await dialog.getByRole('combobox', { name: SEARCH_FIELD_NAME }).fill('the');
      const group = dialog.getByRole('group', { name: /^In your highlights/ });
      await expect(group).toBeVisible();
      await expect(group.locator('ui-highlight mark.ui-highlight__passage').first()).toBeVisible();
      const row = group.getByRole('option').first();
      expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await row.click();
      await expect(page).toHaveURL(/\/links\?.*preview=/);
      await expect(page.locator('ui-reader')).toBeVisible();
      await expect(
        page.locator('ui-reader mark.ui-reader-spans__mark--active').first(),
      ).toBeInViewport();
    },
  );

  test(
    'a search with no highlight match has no group',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await seedSession(page);
      await page.goto('/links?q=zzzqq');
      await expect(
        page.getByRole('heading', { name: /Nothing found|Search/ }).first(),
      ).toBeVisible();
      await expect(page.getByRole('region', { name: /^In your highlights/ })).toHaveCount(0);
    },
  );

  test(
    'Revisit offers three highlights, Show others brings different ones and Open at this place opens Reader',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await fakeThirdPartyPages(page.context());
      await seedSession(page);
      await page.goto('/revisit');
      const group = page.getByRole('region', { name: /^From your highlights/ });
      await expect(group).toBeVisible();
      const cards = group.locator('ui-highlight-card');
      await expect(cards).toHaveCount(3);
      const first = await cards.allInnerTexts();

      await group.getByRole('button', { name: 'Show others' }).click();
      await expect(async () => {
        const next = await cards.allInnerTexts();
        expect(next.length).toBeGreaterThan(0);
        expect(next.some((text) => first.includes(text))).toBe(false);
      }).toPass();

      await group
        .getByRole('button', { name: /^Open at this place in / })
        .first()
        .click();
      await expect(page).toHaveURL(/\/links\?.*preview=/);
      await expect(page.locator('ui-reader')).toBeVisible();
      await expect(page).not.toHaveURL(/highlight=/);
      await expect(
        page.locator('ui-reader mark.ui-reader-spans__mark--active').first(),
      ).toBeInViewport();
    },
  );
});
