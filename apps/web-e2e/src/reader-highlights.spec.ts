import { type BrowserContext, type Locator, type Page } from '@playwright/test';
import { E2E_TAG } from './models/e2e-tag.const';
import { openCardMenu } from './support/card-menu';
import { seedSession } from './support/mock-session';
import { isCompact, isPhone } from './support/sidebar';
import { expect, test } from './support/test';

// The first readable link of the mock library starts with two highlights that are real marks in
// the text (MockHighlightsApi). The second readable one also has the one orphaned passage, so
// "Not in the current copy" has something to show.
const FIRST = 'Angular overview';
const FIRST_COUNT = 2;
const WITH_ORPHAN = 'Saved article 4';
const ORPHAN = 'This sentence was in an earlier copy of the page.';
const ORPHAN_NOTE = 'This passage was in an earlier copy of the page.';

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

/** Opens the first link in Reader (the split panel on a desktop, the pushed page below 80em). */
async function openReader(page: Page, title = FIRST): Promise<Locator> {
  await fakeThirdPartyPages(page.context());
  await seedSession(page);
  await page.goto('/links');
  await expect(page.locator('ui-card').first()).toBeVisible();
  await openCardMenu(
    page.locator('app-link-card', { hasText: title }).first(),
    `Actions for ${title}`,
  );
  await page.getByRole('menuitem', { name: /Preview here/ }).click();
  const preview = page
    .getByRole('dialog', { name: `Preview: ${title}` })
    .or(page.getByRole('region', { name: `Preview: ${title}` }));
  await expect(preview.first()).toBeVisible();
  // A click event on the radio itself (the segmented control's label sits over it).
  await preview.first().getByRole('radio', { name: 'Reader' }).dispatchEvent('click');
  await expect(page.locator('ui-reader')).toBeVisible();
  await expect(page.locator('ui-reader p').first()).toBeVisible();
  return preview.first();
}

/**
 * Selects `length` characters from the start of the n-th long paragraph, the way a pointer
 * selection ends: a live DOM selection, which the reader reports once it settles.
 */
async function selectText(page: Page, paragraph: number, length = 18): Promise<void> {
  // A string, like the other specs: the e2e project has no DOM types.
  await page.evaluate(`(() => {
    const paragraphs = [...document.querySelectorAll('ui-reader p')].filter(
      (p) => (p.textContent ?? '').length > 80,
    );
    const target = paragraphs[${paragraph}];
    if (!target) throw new Error('No paragraph to select in');
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node && (node.textContent ?? '').length < ${length}) node = walker.nextNode();
    if (!node) throw new Error('No text node long enough');
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, ${length});
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  })()`);
}

function notebookButton(page: Page, name: string | RegExp): Locator {
  return page.getByRole('button', { name }).filter({ visible: true }).first();
}

/** The Notebook: a complementary panel beside the text, a sheet on a phone. */
function notebook(page: Page): Locator {
  return isPhone(page)
    ? page.getByRole('dialog', { name: 'Notebook' })
    : page.getByRole('complementary', { name: 'Notebook' });
}

test.describe('Reader highlights and the Notebook (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test(
    'select, highlight, Undo, note and remove, next to the demo highlights that are already marks',
    { tag: [E2E_TAG.Mobile] },
    async ({ page }) => {
      await openReader(page);
      // The mock starts with real, anchored highlights: marks in the text, none orphaned.
      await expect(notebookButton(page, `Notebook ${FIRST_COUNT} highlights`)).toBeVisible();
      const marks = page.locator('ui-reader mark');
      await expect(marks.first()).toBeVisible();
      const baseline = await marks.count();
      expect(baseline).toBeGreaterThanOrEqual(FIRST_COUNT);

      // Select: the toolbar (floating on a desktop and a tablet, the bar on a phone) appears.
      await selectText(page, 0);
      const toolbar = page.getByRole('toolbar', { name: 'Selection' });
      await expect(toolbar).toBeVisible();
      await expect(toolbar.getByRole('button', { name: 'Highlight' })).toBeVisible();
      await expect(toolbar.getByRole('button', { name: 'Note' })).toBeVisible();
      await expect(toolbar.getByRole('button', { name: /Copy/ })).toBeVisible();
      // Every touch target of the phone bar is at least 44px.
      if (isPhone(page)) {
        for (const button of await toolbar.getByRole('button').all()) {
          expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
      }

      // Highlight: the mark shows at once, with "Highlight saved · Undo".
      await toolbar.getByRole('button', { name: 'Highlight' }).click();
      await expect(marks).toHaveCount(baseline + 1);
      await expect(notebookButton(page, `Notebook ${FIRST_COUNT + 1} highlights`)).toBeVisible();
      const toast = page.getByText('Highlight saved');
      await expect(toast).toBeVisible();
      await expect(toolbar).toHaveCount(0);

      // Undo takes it back.
      await page.getByRole('button', { name: 'Undo' }).click();
      await expect(marks).toHaveCount(baseline);
      await expect(notebookButton(page, `Notebook ${FIRST_COUNT} highlights`)).toBeVisible();

      // Note: highlight and open the Notebook on the note editor.
      await selectText(page, 0);
      await expect(toolbar).toBeVisible();
      await toolbar.getByRole('button', { name: 'Note' }).click();
      await expect(notebook(page)).toBeVisible();
      const editor = notebook(page).getByRole('textbox', { name: 'Note' });
      await expect(editor).toBeVisible();
      await editor.fill('Why this matters');
      await notebook(page).getByRole('button', { name: 'Save' }).click();
      await expect(notebook(page).getByText('Why this matters')).toBeVisible();
      await expect(marks).toHaveCount(baseline + 1);
      await expect(
        notebook(page).getByRole('heading', { name: 'Not in the current copy' }),
      ).toHaveCount(0);

      // Phone targets in the sheet are at least 44px (the card's own "Add note" is libs/ui's).
      if (isPhone(page)) {
        const targets = [
          notebook(page)
            .locator('ui-highlight-card')
            .first()
            .getByRole('button', { name: 'Highlight actions' }),
          notebook(page).getByRole('button', { name: 'Copy all' }),
          notebook(page).getByRole('button', { name: 'Share with highlights' }),
        ];
        for (const target of targets) {
          expect((await target.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
      }

      // Remove from the item menu.
      const cards = notebook(page).locator('ui-highlight-card');
      await expect(cards).toHaveCount(FIRST_COUNT + 1);
      await cards
        .filter({ hasText: 'Why this matters' })
        .getByRole('button', { name: 'Highlight actions' })
        .click();
      await page.getByRole('menuitem', { name: 'Remove highlight' }).click();
      await expect(marks).toHaveCount(baseline);
      await expect(cards).toHaveCount(FIRST_COUNT);

      // Copy all is there, and Share with highlights is open while an own passage is left.
      await expect(notebook(page).getByRole('button', { name: 'Copy all' })).toBeEnabled();
      await expect(
        notebook(page).getByRole('button', { name: 'Share with highlights' }),
      ).toBeEnabled();
    },
  );

  test('the one orphaned demo highlight sits in its own group with a note that says why', async ({
    page,
  }) => {
    await openReader(page, WITH_ORPHAN);
    // The other highlights of this article are real marks; the orphan has none.
    await expect(page.locator('ui-reader mark').first()).toBeVisible();
    await notebookButton(page, /^Notebook/).click();
    await expect(
      notebook(page).getByRole('heading', { name: 'Not in the current copy' }),
    ).toBeVisible();
    const card = notebook(page).locator('ui-highlight-card', { hasText: ORPHAN });
    await expect(card).toBeVisible();
    await expect(card).toContainText(ORPHAN_NOTE);
    await expect(page.locator('ui-reader').getByText(ORPHAN)).toHaveCount(0);
  });

  test('an article without highlights hints at selecting text, once', async ({ page }) => {
    const WITHOUT = 'Saved article 34';
    await openReader(page, WITHOUT);
    const hint = page.getByText('Select any text to highlight it or add a note');
    await expect(hint).toBeVisible();
    // The Notebook says the same where the list would be.
    await notebookButton(page, /^Notebook/).click();
    await expect(
      notebook(page).getByText('Select text in the article to highlight it or add a note.'),
    ).toBeVisible();
    // Closed with the ×, it is not asked again on this device, even after a reload.
    await page.getByRole('button', { name: 'Dismiss the hint' }).filter({ visible: true }).click();
    await expect(hint).toHaveCount(0);
    // A fresh page load, another article without highlights: no hint.
    await openReader(page, 'Saved article 37');
    await expect(page.locator('ui-reader p').first()).toBeVisible();
    await expect(hint).toHaveCount(0);
  });

  test('the Notebook is 400px wide beside the text and closes with its button', async ({
    page,
  }) => {
    test.skip(isPhone(page), 'the phone has a sheet');
    await openReader(page);
    await notebookButton(page, /^Notebook/).click();
    const panel = notebook(page);
    await expect(panel).toBeVisible();
    expect((await panel.boundingBox())?.width).toBeCloseTo(400, 0);
    await expect(panel.getByRole('tab', { name: /Highlights/ })).toBeVisible();
    await expect(panel.getByRole('tab', { name: 'Digest' })).toBeVisible();
    await panel.getByRole('button', { name: 'Close Notebook' }).click();
    await expect(panel).toHaveCount(0);
  });

  test('Details and the Notebook share the right side, each reachable from the other', async ({
    page,
  }) => {
    test.skip(isPhone(page), 'the phone has its own check below');
    if (!isCompact(page)) {
      // Wide enough for the split toolbar to keep Details as its own button (a 57rem panel).
      await page.setViewportSize({ width: 1920, height: 900 });
    }
    const preview = await openReader(page);
    const details = preview.getByRole('button', { name: 'Details', exact: true });
    const notebookToggle = notebookButton(page, /^Notebook/);
    const detailsPanel = preview.locator('app-preview-details');

    await notebookToggle.click();
    await expect(notebook(page)).toBeVisible();
    await expect(notebookToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(details).toHaveAttribute('aria-pressed', 'false');

    // Details while the Notebook is open: the Notebook steps aside.
    await details.click();
    await expect(detailsPanel).toBeVisible();
    await expect(notebook(page)).toHaveCount(0);
    await expect(details).toHaveAttribute('aria-pressed', 'true');
    await expect(notebookToggle).toHaveAttribute('aria-pressed', 'false');

    // And the Notebook takes the place back.
    await notebookToggle.click();
    await expect(notebook(page)).toBeVisible();
    await expect(detailsPanel).toHaveCount(0);
    await expect(details).toHaveAttribute('aria-pressed', 'false');

    await notebook(page).getByRole('button', { name: 'Close Notebook' }).click();
    await details.click();
    await expect(detailsPanel).toBeVisible();
  });

  test(
    'on the phone Details (in ⋯) work after the Notebook sheet and close it when it opens',
    { tag: E2E_TAG.Phone },
    async ({ page }) => {
      test.skip(!isPhone(page), 'the sheet is the phone layout');
      const preview = await openReader(page);
      await notebookButton(page, /^Notebook/).click();
      await expect(notebook(page)).toBeVisible();
      await notebook(page).getByRole('button', { name: 'Close Notebook' }).click();
      await expect(notebook(page)).toHaveCount(0);

      await preview.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('menuitemcheckbox', { name: 'Details' }).click();
      await expect(preview.locator('app-preview-details')).toBeVisible();

      await notebookButton(page, /^Notebook/).click();
      await expect(notebook(page)).toBeVisible();
      await expect(preview.locator('app-preview-details')).toHaveCount(0);
    },
  );

  test('a sage mark is clickable and opens the Notebook on it', async ({ page }) => {
    test.skip(isPhone(page), 'checked on the wider layouts');
    await openReader(page);
    await selectText(page, 1, 22);
    await page
      .getByRole('toolbar', { name: 'Selection' })
      .getByRole('button', { name: 'Highlight' })
      .click();
    const mark = page.locator('ui-reader mark').first();
    await expect(mark).toBeVisible();
    // The underline cue (not the fill alone) tells a highlight apart.
    await expect(mark).toHaveCSS('text-decoration-line', /underline/);
    await mark.click();
    await expect(notebook(page)).toBeVisible();
    await expect(notebook(page).locator('ui-highlight-card[aria-current="true"]')).toBeVisible();
  });
});
