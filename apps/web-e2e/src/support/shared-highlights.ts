import type { Browser, BrowserContext, Locator, Page, TestInfo } from '@playwright/test';
import { isPhone } from './sidebar';

// Same value as MOCK_LINK_SHARES_STORAGE_KEY in apps/web/src/app/features/reader/share/mock/models.
export const MOCK_LINK_SHARES_KEY = 'sm-mock-link-shares';

/** The mock article shares as the owner's page stores them (the mock "server"). */
export function readLinkShares(page: Page): Promise<string> {
  return page.evaluate((key) => localStorage.getItem(key) ?? '[]', MOCK_LINK_SHARES_KEY);
}

/**
 * A guest in a fresh browser context: same device as the project, no session, and the owner's mock
 * article shares copied in (the mock library is the same everywhere, so this is the server).
 */
export async function asGuest(
  browser: Browser,
  testInfo: TestInfo,
  shares: string,
): Promise<{ context: BrowserContext; guest: Page }> {
  const { baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } =
    testInfo.project.use;
  const context = await browser.newContext({
    baseURL,
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
    reducedMotion: 'reduce',
  });
  const guest = await context.newPage();
  await guest.route('**/api/monitoring/config', (route) =>
    route.fulfill({ json: { dsn: null, environment: 'test', release: null } }),
  );
  await guest.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [MOCK_LINK_SHARES_KEY, shares],
  );
  return { context, guest };
}

/** The Notebook: a complementary panel beside the text, a sheet on a phone. */
export function notebookOf(page: Page): Locator {
  return isPhone(page)
    ? page.getByRole('dialog', { name: 'Notebook' })
    : page.getByRole('complementary', { name: 'Notebook' });
}
