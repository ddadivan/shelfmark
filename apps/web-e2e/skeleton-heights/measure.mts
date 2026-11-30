/**
 * Measures a settings page at every window width and prints the rows of its table in
 * `apps/web/src/_skeleton-heights.scss` (see the header of that file).
 *
 *   node apps/web-e2e/skeleton-heights/measure.mts <library|account|appearance|notifications|ai> <fine|coarse> [real]
 *
 * Needs the web app on `http://localhost:${E2E_PORT:-4200}` (`npm start`). The page is read signed in
 * as the mock demo account (`real`: a regular mock account, as the AI table is); a window 360 to
 * 1300px wide changes one pixel at a time, waiting two frames for the layout each time, and a row is
 * printed where a height changes: `(min width, (section heights))`. For `ai` each row also has the
 * heights of the first section's rows, first: `(min, (rows), (sections))`.
 */
import { chromium } from '@playwright/test';

const [page = 'library', pointer = 'fine', account = 'demo'] = process.argv.slice(2);
const port = process.env['E2E_PORT'] ?? '4200';
const FROM = 360;
const TO = 1300;
const withRows = page === 'ai';
const demo = account !== 'real';

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 900, height: 900 },
  ...(pointer === 'coarse' ? { hasTouch: true, isMobile: true } : {}),
});
const tab = await context.newPage();
await tab.addInitScript(
  ([isDemo, ai]) => {
    if (sessionStorage.getItem('seeded')) {
      return;
    }
    sessionStorage.setItem('seeded', '1');
    const user = {
      id: 'e2e',
      name: 'E2E User',
      email: 'e2e@example.com',
      image: null,
      isDemo,
      demoExpiresAt: isDemo ? new Date(Date.now() + 86_400_000).toISOString() : null,
    };
    localStorage.setItem('sm-mock-session', JSON.stringify(user));
    localStorage.setItem('sm-mock-whats-new-seen', '999.999.999');
    localStorage.setItem('sm-mock-ai-announcement', '1');
    if (ai) {
      localStorage.setItem('sm-mock-ai', '{"settings":{"enabled":true},"introSeen":true}');
    }
  },
  [demo, withRows] as const,
);
await tab.goto(`http://localhost:${port}/settings/${page}`);
await tab.waitForSelector('ui-settings-section');
await tab.waitForTimeout(3000);

const READ = `(() => {
  const sections = [...document.querySelectorAll('ui-settings-section')];
  if (!sections[0]) return null;
  const heights = (list) => list.map((el) => Math.round(el.getBoundingClientRect().height));
  return { sections: heights(sections), rows: heights([...sections[0].querySelectorAll('ui-settings-row')]) };
})()`;

let last = '';
for (let width = FROM; width <= TO; width++) {
  await tab.setViewportSize({ width, height: 900 });
  await tab.evaluate(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
  );
  const read = await tab.evaluate<{ sections: number[]; rows: number[] } | null>(READ);
  if (!read) {
    continue;
  }
  const row = withRows
    ? `(${width}, (${read.rows.join(', ')}), (${read.sections.join(', ')}))`
    : `(${width}, (${read.sections.join(', ')}))`;
  const key = row.slice(row.indexOf(','));
  if (key !== last) {
    console.log(`${row},`);
    last = key;
  }
}
await browser.close();
