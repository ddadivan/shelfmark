import { type BrowserContext, type Locator, type Page } from '@playwright/test';
import { E2E_TAG } from './models/e2e-tag.const';
import { seedAi } from './support/ai';
import { openCardMenu } from './support/card-menu';
import { seedSession } from './support/mock-session';
import { isCompact, isPhone } from './support/sidebar';
import { expect, test } from './support/test';

// The first readable link of the mock library (MockHighlightsApi gives it two highlights that are
// marks in the text; the Digest can quote them).
const FIRST = 'Angular overview';
const QUOTE = "Historically, it's been a challenge";

/** Third-party pages never leave the test machine (as in reader-highlights.spec.ts). */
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
async function openReader(page: Page): Promise<void> {
  await fakeThirdPartyPages(page.context());
  await seedAi(page, { enabled: true });
  await seedSession(page);
  await page.goto('/links');
  await expect(page.locator('ui-card').first()).toBeVisible();
  await openCardMenu(
    page.locator('app-link-card', { hasText: FIRST }).first(),
    `Actions for ${FIRST}`,
  );
  await page.getByRole('menuitem', { name: /Preview here/ }).click();
  const preview = page
    .getByRole('dialog', { name: `Preview: ${FIRST}` })
    .or(page.getByRole('region', { name: `Preview: ${FIRST}` }));
  await expect(preview.first()).toBeVisible();
  await preview.first().getByRole('radio', { name: 'Reader' }).dispatchEvent('click');
  await expect(page.locator('ui-reader')).toBeVisible();
  await expect(page.locator('ui-reader p').first()).toBeVisible();
}

/** Selects `length` characters from the start of the n-th long paragraph (a live DOM selection). */
async function selectText(page: Page, paragraph: number, length = 18): Promise<void> {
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

/** The Notebook: a complementary panel beside the text, a sheet on a phone. */
function notebook(page: Page): Locator {
  return isPhone(page)
    ? page.getByRole('dialog', { name: 'Notebook' })
    : page.getByRole('complementary', { name: 'Notebook' });
}

function askButton(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Ask about this article' })
    .filter({ visible: true })
    .first();
}

function composer(page: Page): Locator {
  return notebook(page).getByRole('textbox', { name: 'Ask about this article' });
}

/** Asks in the open Ask tab and waits until the answer is complete (the actions show). */
async function ask(page: Page, question: string): Promise<void> {
  await composer(page).fill(question);
  await composer(page).press('Enter');
}

test.describe('Ask about this article and the Digest (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test(
    'ask with a selected passage, cite, add to the digest, save as note and ask a follow-up',
    { tag: [E2E_TAG.Mobile] },
    async ({ page }) => {
      await openReader(page);

      // Select text: the toolbar has Ask while AI is on; it opens the Ask tab with "About".
      await selectText(page, 0, 24);
      const toolbar = page.getByRole('toolbar', { name: 'Selection' });
      await expect(toolbar.getByRole('button', { name: 'Ask' })).toBeVisible();
      await toolbar.getByRole('button', { name: 'Ask' }).click();
      await expect(notebook(page)).toBeVisible();
      await expect(composer(page)).toBeFocused();
      // The composer stays inside the sheet or panel (on a phone the sheet has its own height).
      await expect(composer(page)).toBeInViewport();
      await expect(notebook(page).getByText(/^\s*About: “/)).toBeVisible();
      // The real allowance from the API, and the shared line on the wider layouts.
      const allowance = notebook(page).getByText(/\d+ of \d+ questions left (this month|today)/);
      await expect(allowance).toBeVisible();
      if (!isPhone(page)) {
        await expect(allowance).toContainText('shared with Ask your shelf');
      }

      // The answer streams with ¶ citations and the three actions.
      await ask(page, 'What is this article about?');
      const entry = notebook(page).locator('app-notebook-ask-entry').first();
      await expect(entry.getByRole('button', { name: /Go to paragraph \d+/ }).first()).toBeVisible({
        timeout: 15_000,
      });
      await expect(entry.getByRole('button', { name: 'Copy' })).toBeVisible();
      // The question went with its quote and the chip is gone.
      await expect(entry.getByText(/About: “/)).toBeVisible();
      await expect(composer(page)).toHaveAttribute('placeholder', 'Ask a follow-up');

      // Add to digest: a point lands in the Digest tab.
      await entry.getByRole('button', { name: 'Add to digest' }).click();
      await expect(page.getByText('Added to your digest')).toBeVisible();

      // Save as note: asks first, then appends.
      await entry.getByRole('button', { name: 'Save as note' }).click();
      const dialog = page.getByRole('dialog', { name: 'Add this answer to your note?' });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Add to note' }).click();
      await expect(page.getByText('Added to your note')).toBeVisible();

      // A follow-up is a second entry; starters stay under the last answer.
      await expect(
        notebook(page).getByRole('button', { name: 'Key points in 5 lines' }),
      ).toBeVisible();
      await ask(page, 'And what should I do next?');
      await expect(notebook(page).locator('app-notebook-ask-entry')).toHaveCount(2);
      await expect(
        notebook(page)
          .locator('app-notebook-ask-entry')
          .nth(1)
          .getByRole('button', { name: 'Copy' }),
      ).toBeVisible({ timeout: 15_000 });

      // The digest point from the answer is there and saves.
      await notebook(page).getByRole('tab', { name: 'Digest' }).click();
      await expect(notebook(page).getByRole('textbox', { name: 'Point 1' })).not.toHaveValue('');
      await notebook(page).getByRole('button', { name: 'Save to card' }).click();
      await expect(notebook(page).getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

      // A citation flashes its paragraph in the article (a static sage block under reduced motion).
      await notebook(page).getByRole('tab', { name: 'Ask' }).click();
      await notebook(page)
        .locator('app-notebook-ask-entry')
        .first()
        .getByRole('button', { name: /Go to paragraph \d+/ })
        .first()
        .click();
      await expect(page.locator('ui-reader .ui-reader__flash--static')).toHaveCount(1);
    },
  );

  test(
    'a failed question can be tried again for free and the limit says when to come back',
    { tag: [E2E_TAG.Mobile] },
    async ({ page }) => {
      if (!isCompact(page)) {
        // Wide enough for the split head to keep the Ask spark as its own button (it moves into
        // ⋯ below a 57rem panel).
        await page.setViewportSize({ width: 1920, height: 900 });
      }
      await openReader(page);
      await askButton(page).click();
      await expect(composer(page)).toBeFocused();

      const line = notebook(page).getByText(/\d+ of \d+ questions left (this month|today)/);
      const before = await line.textContent();
      await ask(page, 'ai-fail why is this');
      const entry = notebook(page).locator('app-notebook-ask-entry').first();
      await expect(entry).toContainText('didn’t count toward your limit', { timeout: 15_000 });
      // Nothing was spent.
      await expect(line).toHaveText(before ?? '');
      await expect(entry.getByRole('button', { name: 'Try again' })).toBeVisible();

      await ask(page, 'ai-quota what now');
      const limited = notebook(page).locator('app-notebook-ask-entry').nth(1);
      await expect(limited).toContainText(/used today.s questions/, { timeout: 15_000 });
      // With no questions left the field gives way to the limit line.
      await expect(composer(page)).toHaveCount(0);
    },
  );

  test(
    'the Digest drafts by kind and goal, says why a draft did not come, edits, quotes and saves',
    { tag: [E2E_TAG.Mobile] },
    async ({ page }) => {
      await openReader(page);
      await page
        .getByRole('button', { name: /^Notebook/ })
        .filter({ visible: true })
        .first()
        .click();
      await notebook(page).getByRole('tab', { name: 'Digest' }).click();

      // My goal… needs a goal before it drafts.
      const draft = notebook(page).getByRole('button', { name: 'Draft with AI' });
      await notebook(page).getByRole('button', { name: 'My goal…' }).click();
      await expect(draft).toBeDisabled();
      const goal = notebook(page).getByRole('textbox', {
        name: 'What do you want from this article?',
      });
      await goal.fill('ai-fail');
      await draft.click();
      await expect(notebook(page).getByText(/Couldn.t write a draft right now/)).toBeVisible({
        timeout: 15_000,
      });
      await goal.fill('ai-quota');
      await draft.click();
      await expect(notebook(page).getByText(/used (today|this month).s questions/)).toBeVisible({
        timeout: 15_000,
      });

      // Key points draft: points appear, the button becomes "Draft again".
      await notebook(page).getByRole('button', { name: 'Key points', exact: true }).click();
      await draft.click();
      const first = notebook(page).getByRole('textbox', { name: 'Point 1' });
      await expect(first).toBeVisible({ timeout: 15_000 });
      await expect(notebook(page).getByRole('button', { name: 'Draft again' })).toBeVisible();

      // Edit, add a point, tick the quote from the highlights, save.
      await first.fill('My own first point');
      await notebook(page).getByRole('button', { name: 'Add point' }).click();
      await notebook(page)
        .getByRole('textbox', { name: /^Point \d$/ })
        .last()
        .fill('One more point');
      await notebook(page).locator('ui-checkbox', { hasText: QUOTE }).locator('label').click();
      await expect(notebook(page).getByText('Not saved yet')).toBeVisible();
      await notebook(page).getByRole('button', { name: 'Save to card' }).click();
      await expect(notebook(page).getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
      await expect(notebook(page).getByRole('button', { name: 'Copy as text' })).toBeEnabled();

      // The share switch is live (one share per article); shared-highlights.spec.ts covers it.
      await expect(
        notebook(page).getByRole('switch', { name: 'Show my digest on the shared page' }),
      ).toBeEnabled();
    },
  );

  test('Mark as read at the end of the article sets the progress to done', async ({ page }) => {
    test.skip(isPhone(page), 'checked on the wider layouts');
    await openReader(page);
    const mark = page.getByRole('button', { name: 'Mark as read' });
    // Clicked as it is (not scrolled to): scrolling to the end already stores the progress as done.
    await expect(mark).toBeEnabled();
    await mark.dispatchEvent('click');
    await expect(page.getByText('Marked as read').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marked as read' })).toBeDisabled();
  });

  test('Ask is not offered while AI is off', async ({ page }) => {
    test.skip(isPhone(page), 'checked on the wider layouts');
    await fakeThirdPartyPages(page.context());
    await seedAi(page, { enabled: false });
    await seedSession(page);
    await page.goto('/links');
    await openCardMenu(
      page.locator('app-link-card', { hasText: FIRST }).first(),
      `Actions for ${FIRST}`,
    );
    await page.getByRole('menuitem', { name: /Preview here/ }).click();
    await page
      .getByRole('region', { name: `Preview: ${FIRST}` })
      .getByRole('radio', { name: 'Reader' })
      .dispatchEvent('click');
    await expect(page.locator('ui-reader')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask about this article' })).toHaveCount(0);
    await page
      .getByRole('button', { name: /^Notebook/ })
      .filter({ visible: true })
      .first()
      .click();
    await expect(notebook(page).getByRole('tab', { name: 'Ask' })).toHaveCount(0);
  });
});
