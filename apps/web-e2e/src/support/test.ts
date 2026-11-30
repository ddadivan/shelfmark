import { expect, test as base } from '@playwright/test';

// Same value as MOCK_LATENCY_SCALE_STORAGE_KEY (apps/web/src/app/features/links/models).
const LATENCY_SCALE_KEY = 'sm-mock-latency-scale';
/** Most specs do not check how long the mock APIs take: a tenth of their latency saves the wait. */
const FAST_LATENCY_SCALE = 0.1;
/**
 * Specs that watch a loading state (the boot overlay, the in-app skeletons, a layout shift while
 * data arrives) need the real latency. Others that depend on it set `mockLatencyScale: 1` with
 * `test.use`.
 */
const REAL_LATENCY_SPECS = /(layout-shift|skeleton|overlay-close-shift)/u;

/**
 * `test` with the monitoring config answered for every spec: no API runs in this suite, and the
 * app asks `/api/monitoring/config` once after start-up. The stub says "no Sentry DSN", so the
 * SDK is never loaded and nothing leaves the page. A spec that registers its own catch-all route
 * must `route.fallback()` (not `continue()`) for requests it does not handle, so this stub applies.
 *
 * It also scales the mock APIs' simulated latency (`mockLatencyScale`, 0.1 unless the spec is one
 * that watches loading states). A spec that stores its own scale after this one wins.
 */
export const test = base.extend<{ mockLatencyScale: number }>({
  mockLatencyScale: [FAST_LATENCY_SCALE, { option: true }],
  page: async ({ page, mockLatencyScale }, use, testInfo) => {
    await page.route('**/api/monitoring/config', (route) =>
      route.fulfill({ json: { dsn: null, environment: 'test', release: null } }),
    );
    const scale = REAL_LATENCY_SPECS.test(testInfo.file) ? 1 : mockLatencyScale;
    if (scale !== 1) {
      await page.addInitScript(
        ([key, value]) => {
          if (localStorage.getItem(key) === null) {
            localStorage.setItem(key, value);
          }
        },
        [LATENCY_SCALE_KEY, String(scale)] as const,
      );
    }
    await use(page);
  },
});

export { expect };
