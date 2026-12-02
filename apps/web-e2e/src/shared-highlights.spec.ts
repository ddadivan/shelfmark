import { type BrowserContext, type Locator, type Page } from '@playwright/test';
import { E2E_TAG } from './models/e2e-tag.const';
import { openCardMenu } from './support/card-menu';
import { seedSession } from './support/mock-session';
import { asGuest, notebookOf, readLinkShares } from './support/shared-highlights';
import { isPhone } from './support/sidebar';
import { expect, test } from './support/test';

// The first readable link of the mock library: it starts with two own highlights (real marks in
// the text), so the owner has something to share even before selecting text; the spec adds a
// third one with a note.
const FIRST = 'Angular overview';
// Start of one of the two demo highlights of `FIRST`.
const DEMO = "Historically, it's been a challenge for web developers";
const NOTE = 'Why this matters to me';
const SHARE_DIALOG = 'Share with highlights';
const WELCOME = 'All your links in one place';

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

/** Opens `FIRST` in Reader (the split panel on a desktop, the pushed page below 80em). */
async function openReader(page: Page): Promise<void> {
  await fakeThirdPartyPages(page.context());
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

/** Selects `length` characters from the start of the first long paragraph (a live DOM selection). */
async function selectText(page: Page, length = 24): Promise<void> {
  await page.evaluate(`(() => {
    const target = [...document.querySelectorAll('ui-reader p')].find(
      (p) => (p.textContent ?? '').length > 80,
    );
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

/** Highlights the start of the article with a note and opens the Notebook on it. */
async function highlightWithNote(page: Page): Promise<void> {
  await selectText(page);
  const toolbar = page.getByRole('toolbar', { name: 'Selection' });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', { name: 'Note' }).click();
  const editor = notebookOf(page).getByRole('textbox', { name: 'Note' });
  await expect(editor).toBeVisible();
  await editor.fill(NOTE);
  await notebookOf(page).getByRole('button', { name: 'Save' }).click();
  await expect(notebookOf(page).getByText(NOTE)).toBeVisible();
}

function shareDialog(page: Page): Locator {
  return page.getByRole('dialog', { name: SHARE_DIALOG });
}

/** Opens the Notebook (the panel beside the text, the sheet on a phone). */
async function openNotebook(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: /^Notebook/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(notebookOf(page)).toBeVisible();
}

/** Opens the share dialog from the Notebook footer and creates the link; returns the page address. */
async function createLink(page: Page): Promise<string> {
  await notebookOf(page).getByRole('button', { name: SHARE_DIALOG }).click();
  const dialog = shareDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Create link' }).click();
  const field = dialog.getByLabel('Link to the shared page');
  await expect(field).toHaveValue(/\/s\/[A-Za-z0-9_-]{22}$/);
  return new URL(await field.inputValue()).pathname;
}

test.describe('Share with highlights (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test(
    'share, open as a guest, sign in and save with the sender’s highlights',
    { tag: [E2E_TAG.Mobile] },
    async ({ page, browser }, testInfo) => {
      await page
        .context()
        .grantPermissions(['clipboard-read', 'clipboard-write'])
        .catch(() => undefined);
      await openReader(page);
      await highlightWithNote(page);

      // Pick passages: both own highlights are ticked, Select all / Clear all, notes on, name on.
      await notebookOf(page).getByRole('button', { name: SHARE_DIALOG }).click();
      const dialog = shareDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('3 of 3 highlights')).toBeVisible();
      await expect(dialog.getByRole('checkbox')).toHaveCount(3);
      await dialog.getByRole('button', { name: 'Clear all' }).click();
      await expect(dialog.getByText('0 of 3 highlights')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Create link' })).toBeDisabled();
      await dialog.getByRole('button', { name: 'Select all' }).click();
      await expect(dialog.getByRole('switch', { name: 'Show my notes' })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await expect(dialog.getByRole('switch', { name: 'Show my name' })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      // Nothing is public until the link is created; the digest switch only shows with a digest.
      expect(await readLinkShares(page)).toBe('[]');
      await expect(dialog.getByRole('switch', { name: 'Show my digest' })).toHaveCount(0);
      await dialog.getByRole('button', { name: 'Create link' }).click();
      const field = dialog.getByLabel('Link to the shared page');
      await expect(field).toHaveValue(/\/s\/[A-Za-z0-9_-]{22}$/);
      const path = new URL(await field.inputValue()).pathname;
      await expect(dialog.getByText('Not shown in search engines')).toBeVisible();
      await dialog.getByRole('button', { name: 'Copy link' }).click();
      await expect(page.getByText('Link copied')).toBeVisible();

      // A guest opens it: the picked passages, the note, the first name, the original, no copy.
      const { context, guest } = await asGuest(browser, testInfo, await readLinkShares(page));
      await guest.goto(path);
      await expect(guest.getByRole('heading', { level: 1, name: FIRST })).toBeVisible();
      await expect(guest.getByText('Shared by E2E')).toBeVisible();
      await expect(guest.getByText('3 highlights')).toBeVisible();
      await expect(guest.getByText(DEMO)).toBeVisible();
      await expect(guest.getByText(NOTE)).toBeVisible();
      await expect(guest.getByRole('link', { name: 'Read the article' })).toHaveAttribute(
        'href',
        /^https:\/\//,
      );
      await expect(guest.getByRole('link', { name: 'Start your own shelf' }).first()).toBeVisible();
      await expect(guest.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        'noindex, nofollow',
      );
      if (isPhone(guest)) {
        for (const name of ['Read the article', 'Save to my shelf']) {
          const target = guest.getByRole(name === 'Save to my shelf' ? 'button' : 'link', { name });
          expect((await target.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
      }

      // Save as a guest: sign in first, then it is saved once, with the sender's highlights.
      await guest.getByRole('button', { name: 'Save to my shelf' }).click();
      await expect(guest).toHaveURL(/\/sign-in\?returnUrl=%2Fs%2F/);
      await guest.getByRole('button', { name: 'Continue with GitHub' }).click();
      await expect(guest).toHaveURL(new RegExp(`${path}$`));
      await expect(guest.getByText(/Added E2E.s 3 highlights to your saved copy/)).toBeVisible();
      await expect(guest.getByRole('button', { name: 'Saved' })).toBeVisible();
      expect(
        await guest.evaluate(() => sessionStorage.getItem('sm-pending-shared-save')),
      ).toBeNull();

      // Open: the saved link, and the received highlights read "from E2E" (no note editing).
      await guest.getByRole('button', { name: 'Open', exact: true }).click();
      const welcome = guest.getByRole('dialog', { name: WELCOME });
      await expect(welcome).toBeVisible();
      await welcome.getByRole('button', { name: 'Skip' }).click();
      const preview = guest
        .getByRole('dialog', { name: `Preview: ${FIRST}` })
        .or(guest.getByRole('region', { name: `Preview: ${FIRST}` }));
      await expect(preview.first()).toBeVisible();
      await preview.first().getByRole('radio', { name: 'Reader' }).dispatchEvent('click');
      await expect(guest.locator('ui-reader')).toBeVisible();
      await guest
        .getByRole('button', { name: /^Notebook/ })
        .filter({ visible: true })
        .first()
        .click();
      const received = notebookOf(guest).locator('ui-highlight-card', { hasText: 'from E2E' });
      await expect(received).toHaveCount(3);
      await expect(received.first().getByRole('button', { name: 'Add note' })).toHaveCount(0);
      await context.close();
    },
  );

  test(
    'Stop sharing asks first, then the page answers "no longer shared"',
    { tag: [E2E_TAG.Mobile] },
    async ({ page, browser }, testInfo) => {
      await openReader(page);
      await openNotebook(page);
      const path = await createLink(page);
      const dialog = shareDialog(page);

      // The question names what happens; Keep sharing leaves the link as it was.
      await dialog.getByRole('button', { name: 'Stop sharing' }).click();
      await expect(
        dialog.getByText(
          'Stop sharing this link? People who open it will see that it is no longer shared.',
        ),
      ).toBeVisible();
      await dialog.getByRole('button', { name: 'Keep sharing' }).click();
      await expect(dialog.getByLabel('Link to the shared page')).toHaveValue(
        new RegExp(`${path}$`),
      );

      const live = await asGuest(browser, testInfo, await readLinkShares(page));
      await live.guest.goto(path);
      await expect(live.guest.getByRole('heading', { level: 1, name: FIRST })).toBeVisible();
      await live.context.close();

      // Stop: the dialog closes and the link is gone at once, for good.
      await dialog.getByRole('button', { name: 'Stop sharing' }).click();
      await dialog.getByRole('button', { name: 'Stop sharing' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText('Sharing stopped')).toBeVisible();
      const gone = await asGuest(browser, testInfo, await readLinkShares(page));
      await gone.guest.goto(path);
      await expect(
        gone.guest.getByRole('heading', { level: 1, name: 'This link is no longer shared' }),
      ).toBeVisible();
      await expect(gone.guest.getByText(DEMO)).toHaveCount(0);
      // A malformed token is the same page.
      await gone.guest.goto('/s/not-a-token');
      await expect(
        gone.guest.getByRole('heading', { level: 1, name: 'This link is no longer shared' }),
      ).toBeVisible();
      await gone.context.close();
    },
  );

  test(
    'the Digest switch opens the dialog when nothing is shared, then follows the share',
    { tag: [E2E_TAG.Mobile] },
    async ({ page, browser }, testInfo) => {
      await openReader(page);
      await openNotebook(page);
      await notebookOf(page).getByRole('tab', { name: 'Digest' }).click();

      // The page only shows a saved digest.
      await notebookOf(page).getByRole('button', { name: 'Add point' }).click();
      await notebookOf(page).getByRole('textbox', { name: 'Point 1' }).fill('Links rot quietly');
      await notebookOf(page).getByRole('button', { name: 'Save to card' }).click();
      await expect(notebookOf(page).getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

      // Nothing is shared yet: the switch opens the dialog instead of publishing, and stays off.
      const digestSwitch = notebookOf(page).getByRole('switch', {
        name: 'Show my digest on the shared page',
      });
      await digestSwitch.click();
      const dialog = shareDialog(page);
      await expect(dialog).toBeVisible();
      expect(await readLinkShares(page)).toBe('[]');
      await dialog.getByRole('button', { name: 'Close' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(digestSwitch).toHaveAttribute('aria-checked', 'false');
      expect(await readLinkShares(page)).toBe('[]');

      // Again, and this time the dialog creates the link with the digest.
      await digestSwitch.click();
      await expect(dialog).toBeVisible();
      const inDialog = dialog.getByRole('switch', { name: 'Show my digest' });
      await expect(inDialog).toHaveAttribute('aria-checked', 'false');
      await inDialog.click();
      await dialog.getByRole('button', { name: 'Create link' }).click();
      const path = new URL(await dialog.getByLabel('Link to the shared page').inputValue())
        .pathname;
      await dialog.getByRole('button', { name: 'Close' }).click();
      await expect(dialog).toHaveCount(0);

      // The tab's switch reads the share; a guest sees the digest.
      await expect(digestSwitch).toHaveAttribute('aria-checked', 'true');
      const shown = await asGuest(browser, testInfo, await readLinkShares(page));
      await shown.guest.goto(path);
      await expect(shown.guest.getByText('Links rot quietly')).toBeVisible();
      await shown.context.close();

      // Off again: the same link, without the digest.
      await digestSwitch.click();
      await expect(digestSwitch).toHaveAttribute('aria-checked', 'false');
      await expect(dialog).toHaveCount(0);
      const hidden = await asGuest(browser, testInfo, await readLinkShares(page));
      await hidden.guest.goto(path);
      await expect(hidden.guest.getByRole('heading', { level: 1, name: FIRST })).toBeVisible();
      await expect(hidden.guest.getByText('Links rot quietly')).toHaveCount(0);
      await hidden.context.close();
    },
  );

  test('the card menu offers Share with highlights only for a link that has highlights', async ({
    page,
  }) => {
    await seedSession(page);
    await page.goto('/links');
    await expect(page.locator('ui-card').first()).toBeVisible();
    const cards = page.locator('app-link-card');
    const withHighlights = cards.filter({ has: page.locator('ui-highlight-line') }).first();
    await openCardMenu(withHighlights, /^Actions for /);
    await expect(page.getByRole('menuitem', { name: SHARE_DIALOG })).toBeVisible();
    await page.keyboard.press('Escape');
    const without = cards.filter({ hasNot: page.locator('ui-highlight-line') }).first();
    await openCardMenu(without, /^Actions for /);
    await expect(page.getByRole('menuitem', { name: SHARE_DIALOG })).toHaveCount(0);
  });
});
