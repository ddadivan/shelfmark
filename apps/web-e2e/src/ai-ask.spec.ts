import type { Locator, Page } from '@playwright/test';
import { E2E_TAG } from './models/e2e-tag.const';
import { seedAi } from './support/ai';
import { seedSession } from './support/mock-session';
import { isCompact, isPhone } from './support/sidebar';
import { SEARCH_BUTTON, SEARCH_FIELD_NAME } from './support/search-button';
import { expect, test } from './support/test';

// Same values as MOCK_LINKS_SCENARIO_KEY / Showcase and MOCK_AI_STORAGE_KEY in apps/web: the mock
// starts from the demo library (with the AI-4 ramen and coat links), the AI account from here.
const SCENARIO_KEY = 'sm-mock-links-scenario';
const SHOWCASE = 'showcase';
const MOCK_AI_KEY = 'sm-mock-ai';
const SEEDED_FLAG = 'ai-ask-seeded';
const RAMEN = 'What did I save about ramen?';
/** The mobile shell (tab bar with Ask, the full-screen Ask page) is below 64em. */
const COMPACT_MAX_PX = 1024;

/** Signed in on All links of the demo library, AI and Ask on (AI pack, 50 questions a day). */
async function openLibrary(page: Page): Promise<void> {
  const account = { settings: { enabled: true, ask: true }, introSeen: true };
  await page.addInitScript(
    ([scenarioKey, scenario, key, flag, value]) => {
      sessionStorage.setItem(scenarioKey, scenario);
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1');
        localStorage.setItem(key, value);
      }
    },
    [SCENARIO_KEY, SHOWCASE, MOCK_AI_KEY, SEEDED_FLAG, JSON.stringify(account)],
  );
  await seedSession(page);
  await page.goto('/links');
  await expect(page.locator('ui-card').first()).toBeVisible();
}

/** The conversation column of the Ask page (the start or the chat, and the composer). */
function askPage(page: Page): Locator {
  return page.locator('.ask-page__main');
}

/**
 * Opens the Ask page (`/ask`): the header Ask pill from 64em (Ask history: the page with the
 * conversation list), the Ask tab of the mobile shell. Resolves with its conversation column.
 */
async function openAsk(page: Page): Promise<Locator> {
  if (isCompact(page)) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Ask' }).click();
  } else {
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
  }
  await expect(page).toHaveURL('/ask');
  const main = askPage(page);
  await expect(main.getByRole('textbox', { name: 'Ask about your links' })).toBeVisible();
  return main;
}

/**
 * Opens the Ask drawer the way it still opens from 64em: a question handed over from the search
 * dialog's Ask row (Ctrl+K on a settings page). Resolves with the drawer.
 */
async function openDrawer(page: Page, question: string): Promise<Locator> {
  await page.goto('/settings/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: SEARCH_FIELD_NAME }).fill(question);
  await page.getByRole('option', { name: `Ask your shelf: “${question}”` }).click();
  const panel = page.getByRole('dialog', { name: 'Ask your shelf' });
  await expect(panel).toBeVisible();
  return panel;
}

async function ask(scope: Locator, question: string): Promise<void> {
  const field = scope.getByRole('textbox', { name: 'Ask about your links' });
  // The field is locked while the previous answer streams; typing before it opens races the reset.
  await expect(field).toBeEnabled();
  // The reset after the previous answer can still clear what was typed: type again until the
  // question shows as a new entry.
  const entries = scope.locator('app-ask-entry');
  const before = await entries.count();
  await expect(async () => {
    if ((await entries.count()) === before) {
      await field.fill(question);
      await field.press('Enter');
    }
    await expect(entries).toHaveCount(before + 1, { timeout: 1000 });
  }).toPass();
}

/** The status pill on a slow search, then a find with cards; answers the card list. */
async function chat(scope: Locator): Promise<Locator> {
  // The slow trigger holds the pill until the first-output deadline.
  await ask(scope, 'ramen ai-slow');
  await expect(
    scope.getByRole('status').filter({ hasText: 'Searching your links…' }),
  ).toBeVisible();
  await expect(scope).toContainText('Couldn’t get an answer right now.', { timeout: 15_000 });
  await ask(scope, 'find ramen');
  const cards = scope.getByRole('list', { name: 'Links found' });
  await expect(cards.getByRole('listitem').first()).toBeVisible();
  await expect(scope).toContainText(/I found \d+ links? about ramen\./);
  await expect(scope.getByRole('textbox', { name: 'Ask about your links' })).toHaveAttribute(
    'placeholder',
    'Ask a follow-up',
  );
  return cards;
}

/** "The first one" reads the first card, a count, a deeper answer, then New conversation. */
async function followUps(page: Page, scope: Locator, cards: Locator): Promise<void> {
  const firstTitle =
    (await cards.getByRole('listitem').first().locator('[slot="title"]').textContent()) ?? '';
  await ask(scope, 'open the first one');
  await expect(scope.locator('app-ask-entry').last()).toContainText(firstTitle.trim());
  await ask(scope, 'How many links do I have?');
  await expect(scope.locator('app-ask-entry').last()).toContainText(/You have \d+ links\./);
  await ask(scope, 'compare my coats');
  await expect(scope.locator('app-ask-entry').last()).toContainText('Looking closer');
  // The list's New conversation from 64em, the pushed head's in the mobile shell. The answer has
  // finished and its turn is stored, so the leave guard does not ask.
  await expect(scope.getByRole('textbox', { name: 'Ask about your links' })).toBeEnabled();
  await page.getByRole('button', { name: 'New conversation' }).first().click();
  await expect(page).toHaveURL('/ask');
  await expect(scope.locator('app-ask-entry')).toHaveCount(0);
  await expect(scope.getByRole('textbox', { name: 'Ask about your links' })).toHaveAttribute(
    'placeholder',
    'Ask anything about your links',
  );
}

test.describe('Ask your shelf (AI-4 chat, mock API)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test('streams a cited answer with sources; a citation highlights its row', async ({ page }) => {
    await openLibrary(page);
    const panel = await openAsk(page);
    await expect(panel.getByRole('heading', { level: 2, name: 'Ask your shelf' })).toBeVisible();
    await expect(panel).toContainText('50 questions left today');
    await expect(panel.getByRole('button', { name: /^What did I save about / })).toBeVisible();

    await ask(panel, RAMEN);
    await expect(panel.getByRole('button', { name: 'Stop' })).toBeVisible();
    await expect(panel).toContainText('You saved a few ramen recipes.');
    // The composer's fine line says who wrote the answer (Shelf composer).
    await expect(panel).toContainText('Answers are written by AI and can be wrong');
    const sources = panel.getByRole('list', { name: 'Sources from your shelf' });
    await expect(sources.getByRole('listitem')).toHaveCount(3);
    await expect(sources).toContainText(/ramen/i);
    await expect(panel).toContainText('49 questions left today');

    await panel.getByRole('button', { name: 'Source 2' }).click();
    await expect(sources.getByRole('listitem').nth(1).locator('[aria-current="true"]')).toHaveCount(
      1,
    );
    // The panel stays a plain-text answer: no links or images inside the answer text.
    await expect(panel.locator('ui-streaming-answer p a, ui-streaming-answer p img')).toHaveCount(
      0,
    );
  });

  test('says when the links do not answer, shows the limit and recovers from a failure', async ({
    page,
  }) => {
    await openLibrary(page);
    const panel = await openAsk(page);
    await ask(panel, 'What did I save about sourdough?');
    await expect(
      panel.getByRole('button', { name: /^Search “What did I save about sourdough\?”/ }),
    ).toBeVisible();

    await ask(panel, 'ramen ai-fail');
    await expect(panel).toContainText('Couldn’t get an answer right now.');
    await panel.getByRole('button', { name: 'Try again' }).click();
    // The retry streams (the field is locked) and fails again.
    const field = panel.getByRole('textbox', { name: 'Ask about your links' });
    await expect(field).toBeDisabled();
    await expect(field).toBeEnabled();
    await expect(panel).toContainText('Couldn’t get an answer right now.');

    await ask(panel, 'ramen ai-quota');
    await expect(panel).toContainText('You’ve used today’s questions.');
    // The composer steps aside while the limit is reached.
    await expect(panel.getByRole('textbox', { name: 'Ask about your links' })).toHaveCount(0);
  });

  test('the Ask page has no search row: no field, no Ask button, the page starts at the top; other pages keep them', async ({
    page,
  }) => {
    await openLibrary(page);
    const desktop = !isCompact(page);
    const searchField = page.getByRole('combobox', { name: SEARCH_FIELD_NAME });
    // The header's Ask pill (the Ask page's own send button is named differently).
    const askButton = page.locator('.shell__header').getByRole('button', { name: 'Ask' });
    if (desktop) {
      await expect(searchField).toBeVisible();
      await expect(askButton).toBeVisible();
    }
    const main = await openAsk(page);
    await expect(page.locator('app-header-search')).toHaveCount(0);
    await expect(page.locator('app-ask-header-button')).toHaveCount(0);
    await expect(searchField).toHaveCount(0);
    await expect(askButton).toHaveCount(0);
    // A conversation keeps it that way.
    if (desktop) {
      await ask(main, 'find ramen');
      await expect(page).toHaveURL(/\/ask\?c=/);
      await expect(searchField).toHaveCount(0);
      await expect(askButton).toHaveCount(0);
      // The page moves up cleanly: the conversations card sits 24px under the top of the column
      // (the shell's own padding), where the header row used to be.
      const gap = await page.locator('.ask-page__history').evaluate((history) => {
        const column = history.closest('.shell__content');
        const top = column?.getBoundingClientRect().top ?? 0;
        const style = history.ownerDocument.defaultView?.getComputedStyle(history);
        return {
          offset: history.getBoundingClientRect().top - top,
          margin: Number.parseFloat(style?.marginBlockStart ?? '0'),
        };
      });
      expect(gap.margin).toBe(0);
      expect(gap.offset).toBeCloseTo(24, 0);
      // Cmd or Ctrl + K still opens the search dialog (no field takes the shortcut here).
      await page.keyboard.press('Control+k');
      await expect(
        page.getByRole('dialog', { name: 'Search' }).getByRole('combobox', {
          name: SEARCH_FIELD_NAME,
        }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
    }
    // Back on a library page the row is there again (desktop).
    await page.goto('/links');
    await expect(page.locator('ui-card').first()).toBeVisible();
    if (desktop) {
      await expect(searchField).toBeVisible();
      await expect(askButton).toBeVisible();
    }
  });

  test('chats on the desktop page: status pill, cards and their menu, follow-ups, a count, a deeper answer', async ({
    page,
  }) => {
    test.skip((page.viewportSize()?.width ?? 0) < COMPACT_MAX_PX, 'the desktop page is from 64em');
    await openLibrary(page);
    const panel = await openAsk(page);
    const cards = await chat(panel);
    await cards
      .getByRole('button', { name: /^More actions for / })
      .first()
      .click();
    await expect(page.getByRole('menuitem', { name: 'Remind me' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Open side by side' })).toBeVisible();
    await page.keyboard.press('Escape');
    // The stored conversation is the current row of the list.
    await expect(page).toHaveURL(/\/ask\?c=/);
    await expect(
      page.getByRole('complementary', { name: 'Conversations' }).getByRole('link', {
        name: 'find ramen',
      }),
    ).toHaveAttribute('aria-current', 'page');
    await followUps(page, panel, cards);
  });

  test(
    'chats on the phone Ask page with full-width cards',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) >= COMPACT_MAX_PX, 'the mobile shell only');
      await openLibrary(page);
      await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Ask' })
        .click();
      await expect(page).toHaveURL('/ask');
      const main = askPage(page);
      const cards = await chat(main);
      const card = await cards.getByRole('listitem').first().boundingBox();
      const list = await cards.boundingBox();
      if (isPhone(page)) {
        expect(Math.round(card?.width ?? 0)).toBe(Math.round(list?.width ?? -1));
      } else {
        // Three across from 37.5rem of width (a tablet).
        expect(card?.width ?? 0).toBeLessThan((list?.width ?? 0) / 2);
      }
      await followUps(page, main, cards);
    },
  );

  test(
    'a long question the links do not answer never scrolls sideways',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await openLibrary(page);
      const scope = await openAsk(page);
      await ask(
        scope,
        'which of my links explain decorators and how they work in sourdough baking in detail',
      );
      // The button quotes the question short; the search still gets all of it.
      await expect(
        scope.getByRole('button', { name: 'Search “which of my links explain decorators…”' }),
      ).toBeVisible();
      // Nothing scrolls sideways: the document and every scroll area of the page (a box may reach
      // into its parent's padding, like the pushed head's buttons, without scrolling anything).
      const sideways = await page.getByRole('main').evaluate((root) =>
        [root.ownerDocument.documentElement, root, ...root.querySelectorAll('*')]
          .filter((element) => {
            const style = element.ownerDocument.defaultView?.getComputedStyle(element);
            const scrolls =
              element === element.ownerDocument.documentElement ||
              /auto|scroll/u.test(style?.overflowX ?? '');
            return scrolls && element.scrollWidth > element.clientWidth + 1;
          })
          .map((element) => element.tagName.toLowerCase()),
      );
      expect(sideways).toEqual([]);
    },
  );

  test(
    'each new question scrolls the chat so it shows at the top',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      await openLibrary(page);
      const scope = await openAsk(page);
      const entries = scope.locator('app-ask-entry');
      for (const [index, question] of ['find ramen', 'find coats', 'find design'].entries()) {
        await ask(scope, question);
        await expect(entries).toHaveCount(index + 1);
        await expect(scope.getByRole('list', { name: 'Links found' }).nth(index)).toBeVisible();
      }
      await ask(scope, 'find recipes');
      const latest = entries.last();
      await expect(latest).toBeInViewport();
      // The new question starts near the top of what scrolls the chat (or the chat is at its end).
      await expect
        .poll(() =>
          latest.evaluate((entry) => {
            const view = entry.ownerDocument.defaultView;
            let scroller = entry.parentElement;
            while (scroller) {
              const overflow = view?.getComputedStyle(scroller).overflowY ?? '';
              if (
                /auto|scroll/u.test(overflow) &&
                scroller.scrollHeight > scroller.clientHeight + 1
              ) {
                break;
              }
              scroller = scroller.parentElement;
            }
            if (!scroller) return 'no scroller';
            const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
            const offset = entry.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
            return atEnd || offset < 120
              ? true
              : `${scroller.className} top ${scroller.scrollTop} of ${scroller.scrollHeight - scroller.clientHeight}, offset ${Math.round(offset)}`;
          }),
        )
        .toBe(true);
    },
  );

  test('the desktop panel resizes from its edge and keeps the width on the device', async ({
    page,
  }) => {
    test.skip((page.viewportSize()?.width ?? 0) < COMPACT_MAX_PX, 'from 64em only');
    await openLibrary(page);
    let panel = await openDrawer(page, 'ramen recipes');
    const handle = panel.getByRole('separator', { name: 'Resize the panel' });
    await expect(handle).toHaveAttribute('aria-valuenow', '440');
    await handle.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(handle).toHaveAttribute('aria-valuenow', '520');
    const box = await panel.boundingBox();
    expect(Math.round(box?.width ?? 0)).toBe(520);
    // Closed once the answer is stored (else the leave guard asks first).
    await expect(panel.getByRole('textbox', { name: 'Ask about your links' })).toBeEnabled();
    await panel.getByRole('button', { name: 'Close Ask your shelf' }).click();
    await expect(panel).toHaveCount(0);
    panel = await openDrawer(page, 'ramen recipes');
    await expect(panel.getByRole('separator', { name: 'Resize the panel' })).toHaveAttribute(
      'aria-valuenow',
      '520',
    );
    await panel.getByRole('separator', { name: 'Resize the panel' }).dblclick();
    await expect(panel.getByRole('separator', { name: 'Resize the panel' })).toHaveAttribute(
      'aria-valuenow',
      '440',
    );
  });

  test('asks from the end of the search results (⌘K row); Open full page continues it on /ask', async ({
    page,
  }) => {
    test.skip(isCompact(page), 'the mobile shell hands the question to the Ask page');
    await openLibrary(page);
    const panel = await openDrawer(page, 'ramen recipes');
    await expect(panel).toContainText('You saved a few ramen recipes.');
    // Stored once it finished (else the leave guard would ask first).
    await expect(panel.getByRole('textbox', { name: 'Ask about your links' })).toBeEnabled();
    await panel.getByRole('button', { name: 'Open full page' }).click();
    await expect(page).toHaveURL(/\/ask\?c=/);
    await expect(askPage(page)).toContainText('You saved a few ramen recipes.');
  });

  test(
    'the Ask tab replaces Tags on the phone and opens Ask full screen with Back',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) >= COMPACT_MAX_PX, 'the mobile shell only');
      await openLibrary(page);
      const bar = page.getByRole('navigation', { name: 'Main' });
      await expect(bar.getByRole('link', { name: 'Tags' })).toHaveCount(0);
      await bar.getByRole('link', { name: 'Ask' }).click();
      await expect(page).toHaveURL('/ask');
      await expect(page.getByRole('heading', { level: 1, name: 'Ask your shelf' })).toBeVisible();
      // A tab page until something is asked: the tab bar stays, Ask is the current tab.
      await expect(bar.getByRole('link', { name: 'Ask' })).toHaveAttribute('aria-current', 'page');

      // Enter asks (the due-reminder toast of the demo library may float over the send button).
      const field = page.getByRole('textbox', { name: 'Ask about your links' });
      await field.fill(RAMEN);
      await field.press('Enter');
      await expect(askPage(page)).toContainText('You saved a few ramen recipes.');
      await expect(page.getByRole('list', { name: 'Sources from your shelf' })).toBeVisible();
      // Then the conversation is pushed: the question is the title, both bars hide.
      await expect(page.getByRole('heading', { level: 1, name: RAMEN })).toBeVisible();
      await expect(bar).toHaveCount(0);

      // Back starts over on the tab page (the turn is stored: no leave guard).
      await page.getByRole('button', { name: 'Back' }).click();
      await expect(page).toHaveURL('/ask');
      await expect(page.getByRole('heading', { level: 1, name: 'Ask your shelf' })).toBeVisible();
      await expect(bar).toBeVisible();

      // The Conversations sheet lists it.
      await page.getByRole('button', { name: 'Conversations' }).click();
      await expect(page.getByRole('dialog').getByRole('link', { name: RAMEN })).toBeVisible();
    },
  );

  test(
    'tags move into Library while Ask has their tab',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) >= COMPACT_MAX_PX, 'the mobile shell only');
      await openLibrary(page);
      await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Library' })
        .click();
      await expect(page).toHaveURL('/library');
      await expect(page.getByRole('heading', { level: 2, name: 'Tags' })).toBeVisible();
    },
  );

  test(
    '"Ask your shelf about this" in phone search opens the Ask page with the question',
    { tag: E2E_TAG.Mobile },
    async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) >= COMPACT_MAX_PX, 'the mobile shell only');
      await openLibrary(page);
      await page.getByRole('button', { name: SEARCH_BUTTON }).first().click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('radio', { name: 'Ask' })).toHaveCount(0);
      await dialog.getByRole('combobox', { name: SEARCH_FIELD_NAME }).fill('ramen recipes');
      await dialog.getByRole('option', { name: 'Ask your shelf about this' }).click();
      await expect(page).toHaveURL(/\/ask/);
      await expect(askPage(page)).toContainText('You saved a few ramen recipes.');
    },
  );
});

test.describe('Ask in the header with AI off (Shelf: always shown)', () => {
  test.skip(!!process.env['BASE_URL'], 'deployed builds have no mock APIs');

  test('the Ask button shows and offers to turn AI on', async ({ page }) => {
    test.skip(isCompact(page), 'the header shows from 64em');
    await seedSession(page);
    await page.goto('/links');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByRole('dialog', { name: /Turn on AI/ })).toBeVisible();
  });

  test('opening /ask directly with AI off lands on Library and never shows the composer', async ({
    page,
  }) => {
    await seedSession(page);
    await seedAi(page, { enabled: false });
    await page.goto('/ask');
    await expect(page).toHaveURL(/\/library$|\/links/u);
    await expect(page.locator('app-ask-composer')).toHaveCount(0);
  });
});
