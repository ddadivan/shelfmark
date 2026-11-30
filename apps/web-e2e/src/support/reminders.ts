import { type Page } from '@playwright/test';

// Same value as STORAGE_KEY.RemindersSeen (apps/web/src/app/core/storage/models); the e2e project
// cannot import from apps/web.
const REMINDERS_SEEN_KEY = 'sm-reminders-seen';
const FAR_FUTURE = '9999-12-31T00:00:00.000Z';

/**
 * Marks every reminder as announced before the app starts, so the "due" toast stays quiet over
 * the page (it would cover cards and move the measured boxes).
 */
export async function silenceReminders(page: Page): Promise<void> {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [REMINDERS_SEEN_KEY, FAR_FUTURE],
  );
}
