import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openFeed } from './support/a11y-flows';
import { E2E_TAG } from './models/e2e-tag.const';
import { demoUser, seedSession } from './support/mock-session';

// `angular.dev/overview` is the mock's saved link (the duplicate fixture).
const PASTE = [
  'youtube.com/watch?v=signals-deep-dive',
  'https://angular.dev/guide/forms/signals',
  'dev.to/ngrx/signalstore-testing',
  'https://angular.dev/overview',
  'remember to check the RFC',
].join('\n');

/** Puts `text` on the clipboard (the browser context grants clipboard access). */
async function copy(page: Page, text: string): Promise<void> {
  // String script: this project has no DOM lib, and the code runs in the browser anyway.
  await page.evaluate(`navigator.clipboard.writeText(${JSON.stringify(text)})`);
}

/** A paste of `text` on the focused field, the way the browser fires it. */
async function pasteInto(field: Locator, text: string): Promise<void> {
  await field.focus();
  await field.page().evaluate(
    `(() => {
      const data = new DataTransfer();
      data.setData('text/plain', ${JSON.stringify(text)});
      document.activeElement.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      );
    })()`,
  );
}

function list(page: Page): Locator {
  return page.getByRole('dialog', { name: /^Add (\d+ links?|links)$/ });
}

test.describe('paste several links (mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('Cmd/Ctrl+V in the library opens the list; saving lands the links with a summary toast and Undo', async ({
    page,
  }) => {
    await openFeed(page);
    await copy(page, PASTE);
    await page.locator('body').click({ position: { x: 1, y: 1 } });

    await page.keyboard.press('ControlOrMeta+V');

    const dialog = list(page);
    await expect(page.getByRole('dialog', { name: 'Add 3 links' })).toBeVisible();
    await expect(dialog.getByRole('checkbox', { name: 'Select all' })).toBeFocused();
    await expect(dialog.getByText('Found 4 links in what you pasted.')).toBeVisible();
    await expect(dialog.getByText('1 is already on your shelf.')).toBeVisible();
    await expect(
      dialog.getByRole('checkbox', { name: 'Page on angular.dev' }).first(),
    ).toBeChecked();
    const saved = dialog.getByRole('listitem').filter({ hasText: 'Already saved' });
    await expect(saved.getByRole('checkbox')).not.toBeChecked();
    // The text line sits in a warning under the list, shown at once.
    const warning = dialog.getByRole('status').filter({ hasText: 'has no link' });
    await expect(warning).toContainText('1 line of text has no link and is not saved.');
    await expect(warning).toContainText('Check them if a link is missing.');
    await expect(warning.getByText('“remember to check the RFC”')).toBeVisible();
    await expect(dialog.getByRole('button', { name: /^Show all/ })).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Remove Page on youtube.com' }).click();
    await expect(page.getByRole('dialog', { name: 'Add 2 links' })).toBeVisible();
    const tags = dialog.getByRole('combobox', { name: 'Tags for all' });
    await tags.fill('pasted');
    await tags.press('Enter');
    await dialog.getByRole('button', { name: 'Save 2 links' }).click();

    await expect(dialog).toBeHidden();
    const toast = page.getByRole('status').filter({ hasText: '2 links saved to Unsorted' });
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('Titles and previews are still loading');
    const cards = page.locator('ui-card');
    await expect(cards.nth(0)).toContainText('angular.dev');
    await expect(cards.nth(1)).toContainText('dev.to');
    await expect(page.locator('li.library__landed').first()).toBeVisible();

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(cards.nth(0)).not.toContainText('Page on angular.dev');
    await expect(page.getByText('Page on dev.to')).toHaveCount(0);
  });

  test('"New folder" under "Folder for all" creates the folder on Save and files the links in it', async ({
    page,
  }) => {
    await openFeed(page);
    await copy(page, 'angular.dev/guide/forms/signals\ndev.to/ngrx/signalstore-testing');
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('ControlOrMeta+V');

    const dialog = page.getByRole('dialog', { name: 'Add 2 links' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'New folder' }).click();
    const name = page.getByRole('combobox', { name: 'Name of the new folder' });
    await expect(name).toBeFocused();
    await name.fill('Reading list e2e');
    await page.getByRole('option', { name: 'Create folder “Reading list e2e”' }).click();

    await expect(dialog.getByRole('combobox', { name: 'Folder for all' })).toContainText(
      'Reading list e2e',
    );
    await expect(dialog.getByRole('combobox', { name: 'Folder for all' })).toContainText('New');
    await dialog.getByRole('button', { name: 'Save 2 links' }).click();

    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('status').filter({ hasText: '2 links saved to Reading list e2e' }),
    ).toBeVisible();
  });

  test('pasting several links into the Link field turns Add link into the list', async ({
    page,
  }) => {
    await openFeed(page);
    await page.getByRole('button', { name: 'Add link' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add link' });

    await pasteInto(
      dialog.getByLabel('Link', { exact: true }),
      'read https://example.org/a and example.net/b, then www.example.com',
    );

    const many = page.getByRole('dialog', { name: 'Add 3 links' });
    await expect(many).toBeVisible();
    await expect(many.getByLabel('Folder for all')).toBeVisible();
    await expect(many.getByRole('button', { name: 'Save 3 links' })).toBeEnabled();
  });

  test('lines without a link: the first three at once, the rest on "Show all"', async ({
    page,
  }) => {
    await openFeed(page);
    const notes = Array.from({ length: 5 }, (_, index) => `note number ${index + 1}`);
    await copy(page, ['https://example.org/a', 'https://example.net/b', ...notes].join('\n'));
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('ControlOrMeta+V');

    const dialog = list(page);
    const warning = dialog.getByRole('status').filter({ hasText: 'have no links' });
    await expect(warning).toContainText('5 lines of text have no links and are not saved.');
    await expect(warning.getByText('“note number 3”')).toBeVisible();
    await expect(warning.getByText('“note number 4”')).toBeHidden();

    const show = warning.getByRole('button', { name: 'Show all 5' });
    await expect(show).toHaveAttribute('aria-expanded', 'false');
    await show.click();
    await expect(warning.getByText('“note number 5”')).toBeVisible();
    const fewer = warning.getByRole('button', { name: 'Show fewer' });
    await expect(fewer).toHaveAttribute('aria-expanded', 'true');
    await expect(fewer).toBeFocused();
    await fewer.click();
    await expect(warning.getByText('“note number 4”')).toBeHidden();
  });

  test(
    '"Add several links" in Add link switches to a text area that leads into the list (#315)',
    { tag: E2E_TAG.Phone },
    async ({ page }) => {
      await openFeed(page);
      await page.getByRole('button', { name: 'Add link' }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Add link' });
      // The empty Add link panel (Shelf block 2): the paste tip, then "Add several links".
      await expect(dialog.getByText(/Several links at once work too/)).toBeVisible();

      await dialog.getByRole('button', { name: 'Add several links' }).click();
      const several = page.getByRole('dialog', { name: 'Add several links' });
      const text = several.getByRole('textbox', {
        name: 'Paste links, one per line or inside any text',
      });
      await expect(text).toBeFocused();

      // Back to one link and in again: the address field gets focus back.
      await several.getByRole('button', { name: 'One link' }).click();
      await expect(dialog.getByLabel('Link', { exact: true })).toBeFocused();
      await dialog.getByRole('button', { name: 'Add several links' }).click();

      await text.fill('https://example.org/a\nexample.net/b\nsee www.example.com too');
      await several.getByRole('button', { name: 'Find links' }).click();

      const many = page.getByRole('dialog', { name: 'Add 3 links' });
      await expect(many).toBeVisible();
      await expect(many.locator('.paste-many__row')).toHaveCount(3);
      await expect(many.getByRole('button', { name: 'Save 3 links' })).toBeEnabled();
    },
  );

  test(
    '"Add several links" stays reachable once an address is typed, and keeps it',
    { tag: E2E_TAG.Phone },
    async ({ page }) => {
      await openFeed(page);
      await page.getByRole('button', { name: 'Add link' }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Add link' });
      await dialog.getByLabel('Link', { exact: true }).fill('https://example.org/post');
      // The tip is gone with the address, the button is not.
      await expect(dialog.getByText(/Several links at once work too/)).toHaveCount(0);

      await dialog.getByRole('button', { name: 'Add several links' }).click();
      const several = page.getByRole('dialog', { name: 'Add several links' });
      await expect(
        several.getByRole('textbox', { name: 'Paste links, one per line or inside any text' }),
      ).toHaveValue('https://example.org/post');
    },
  );

  test('reduced motion: the saved links fade in instead of dropping', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openFeed(page);
    await copy(page, 'https://example.org/one\nhttps://example.org/two');
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('ControlOrMeta+V');
    const dialog = page.getByRole('dialog', { name: 'Add 2 links' });
    await dialog.getByRole('button', { name: 'Save 2 links' }).click();

    const landed = page.locator('li.library__landed').first();
    await expect(landed).toBeVisible();
    await expect(landed).toHaveCSS('animation-name', 'ui-reveal, ui-land-ring');
  });
});

test.describe('paste several links with a domain rule (#398, mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  // The demo sandbox starts with the rule angular.dev → Angular, #angular.
  test.beforeEach(async ({ page }) => {
    await seedSession(page, demoUser(5));
    await page.goto('/links');
    await expect(page.locator('ui-card').first()).toBeVisible();
  });

  const RULE_PASTE = ['https://angular.dev/guide/routing', 'https://example.org/notes'].join('\n');
  const CHIP = 'Rule: angular.dev → Angular, #angular';

  test(
    'a matching line shows its rule and lands in the rule folder; the others stay',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await page.getByRole('button', { name: 'Add link' }).first().click();
      const field = page
        .getByRole('dialog', { name: 'Add link' })
        .getByLabel('Link', { exact: true });
      await pasteInto(field, RULE_PASTE);

      const dialog = page.getByRole('dialog', { name: 'Add 2 links' });
      const ruled = dialog.getByRole('listitem').filter({ hasText: 'angular.dev' });
      await expect(ruled.getByText(CHIP)).toBeVisible();
      await expect(
        dialog.getByRole('listitem').filter({ hasText: 'example.org' }),
      ).not.toContainText('Rule:');
      await dialog.getByRole('button', { name: 'Save 2 links' }).click();
      await expect(dialog).toBeHidden();
      await expect(
        page.getByRole('status').filter({ hasText: '2 links saved to their folders' }),
      ).toBeVisible();
    },
  );

  test('"Apply domain rules" off saves every line with the folder for all', async ({ page }) => {
    await page.getByRole('button', { name: 'Add link' }).first().click();
    const field = page
      .getByRole('dialog', { name: 'Add link' })
      .getByLabel('Link', { exact: true });
    await pasteInto(field, RULE_PASTE);

    const dialog = page.getByRole('dialog', { name: 'Add 2 links' });
    await expect(dialog.getByText(CHIP)).toBeVisible();
    // A click on the label: the visually hidden input sits under it.
    await dialog.getByText('Apply domain rules', { exact: true }).click();
    await expect(dialog.getByRole('checkbox', { name: 'Apply domain rules' })).not.toBeChecked();
    await expect(dialog.getByText(CHIP)).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Save 2 links' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: '2 links saved to Unsorted' }),
    ).toBeVisible();
  });
});
