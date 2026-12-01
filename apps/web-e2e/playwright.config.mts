import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { getReadyUrl, workspaceRoot } from '@nx/devkit';
// Explicit `.ts` extensions: Nx loads this config with Node's native type stripping.
import { E2E_PROJECT } from './src/models/e2e-project.const.ts';
import { E2E_TAG } from './src/models/e2e-tag.const.ts';
import type { E2eTag } from './src/models/e2e-tag.type.ts';

const isCI = !!process.env['CI'];
// One per core (`E2E_WORKERS` overrides, a number or a percentage such as 100%).
const WORKERS_SETTING = process.env['E2E_WORKERS'] ?? '100%';
const WORKERS = /^\d+$/u.test(WORKERS_SETTING) ? Number(WORKERS_SETTING) : WORKERS_SETTING;
// Not 4200 (the dev server's port): a dev server left running there must not be picked up as the
// server under test. `E2E_REUSE=true` reuses a server that is already listening on the port.
const port = process.env['E2E_PORT'] ?? '4210';
const origin = `http://localhost:${port}`;
const deployedUrl = process.env['BASE_URL'];
const baseURL = deployedUrl || getReadyUrl(origin);

/**
 * The `e2e` build (production plus the hidden /__e2e/csp page) served as static files, on CI and
 * locally: the tests then measure what ships, and a page needs a fraction of the dev server's
 * module requests to start. `tools/e2e/serve-e2e-build.mjs` is one plain Node process: it builds
 * first through Nx (a cache hit when nothing changed) and listens afterwards, so the readiness wait
 * below also waits for the build, and a failed build or a busy port fails with its own message. CI
 * builds the bundle once in the `web-build` job and the shards download it into
 * dist/apps/web-e2e-build (#362): `E2E_PREBUILT=true` serves it as it is, without a build.
 * `E2E_DEV_SERVER=true` serves the dev build instead (hot reload while writing a spec; its first
 * loads are slow, so run few workers).
 */
function serveCommand(): string {
  if (process.env['E2E_DEV_SERVER'] === 'true') return `npx nx run web:serve --port=${port}`;
  return `node tools/e2e/serve-e2e-build.mjs ${port}`;
}

/** Matches a test that carries one of the tags (ADR 0043): `tablet` and `phone` run only those. */
function taggedWith(...tags: E2eTag[]): RegExp {
  return new RegExp(`(^|\\s)(${tags.join('|')})(\\s|$)`);
}

const preset = nxE2EPreset(import.meta.dirname, { testDir: './src' });
// CI also lists the tests that passed only on a retry (#362). The full run's `--reporter=blob,line`
// replaces this list, so ci.yml names the flaky reporter there too.
const FLAKY_REPORTER = './reporters/flaky.reporter.ts';

// Generated as .mts so Node forces ESM; Playwright auto-discovers playwright.config.mts.
export default defineConfig({
  ...preset,
  reporter: isCI ? [...(preset.reporter ?? []), [FLAKY_REPORTER]] : preset.reporter,
  forbidOnly: isCI,
  // The ten slowest tests are listed after a run, so one that creeps past 20 s shows up.
  reportSlowTests: { max: 10, threshold: 20_000 },
  // One retry (ADR 0043): the baseline had no flaky test, and two retries hid flakes and tripled
  // the cost of a real failure.
  retries: isCI ? 1 : 0,
  // The Nx preset runs one worker on CI, so ~350 tests (desktop + phone) ran one by one for about
  // 10 minutes. The specs are `fullyParallel` and keep no shared state (the static server only
  // serves files), so one worker per core. Measured on a 4-core box: a test costs about 3 CPU
  // seconds (a cold app start in a fresh Chromium is half of it) and four workers keep the cores
  // 90% busy, so more workers only add contention and flaky timeouts (8 workers: no faster, 1 to 3
  // failures per run that passed alone).
  workers: WORKERS,
  // An assertion waits for its condition and returns as soon as it holds, so the longer limit costs
  // nothing on a green run; with every core busy a first paint can take longer than the 5 s default.
  expect: { timeout: 10_000 },
  // A test that is slow on a busy runner (a long click-through) fails on its own pace, not on a
  // 30 s default meant for a quiet one; a hung test still fails, after a minute.
  timeout: 60_000,
  use: {
    baseURL,
    trace: 'on-first-retry',
    // The app skips its animations under `prefers-reduced-motion`, so no test waits for a morph or
    // an enter transition it does not check. A spec about motion turns it back on, for a describe
    // with `test.use({ reducedMotion: 'no-preference' })`, for one test with
    // `page.emulateMedia({ reducedMotion: 'no-preference' })` before its `goto`.
    reducedMotion: 'reduce',
    // CI serves the production build, which registers the Angular service worker. On a localhost
    // scope the worker prefetches the whole app (every chunk) before it answers any fetch, so a
    // lazy chunk asked for during the first seconds (the shell after a sign-in click, a landing
    // section) waited up to ~5 s on a busy runner and the next `expect` timed out (#496). On a
    // real domain that prefetch runs when idle and never holds a request. It also answers
    // requests before `page.route` sees them. Only `pwa.spec.ts`, which checks the worker itself,
    // allows it.
    serviceWorkers: 'block',
  },
  // Against a deployed URL there is nothing to start.
  webServer: deployedUrl
    ? undefined
    : {
        command: serveCommand(),
        url: getReadyUrl(origin),
        reuseExistingServer: process.env['E2E_REUSE'] === 'true',
        timeout: 300_000,
        cwd: workspaceRoot,
      },
  // Desktop runs every test. The touch projects run only the tests tagged for them (ADR 0043):
  // most feature flows share their code with desktop, so a full repeat only cost time.
  projects: [
    { name: E2E_PROJECT.Desktop, use: { ...devices['Desktop Chrome'] } },
    // iPad portrait (#316): below 64em, so the mobile shell with the tab bar, at a width that
    // shows two to three columns; touch, so hover-only controls are always visible.
    {
      name: E2E_PROJECT.Tablet,
      grep: taggedWith(E2E_TAG.Mobile, E2E_TAG.Tablet),
      use: {
        ...devices['iPad (gen 7)'],
        defaultBrowserType: 'chromium',
        viewport: { width: 820, height: 1180 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: E2E_PROJECT.Phone,
      grep: taggedWith(E2E_TAG.Mobile, E2E_TAG.Phone),
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
