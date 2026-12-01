import { expect, test as base } from '@playwright/test';
import { LATENCY_SCALE_KEY } from './mock-latency-scale';

/** Most specs do not check how long the mock APIs take: a tenth of their latency saves the wait. */
const FAST_LATENCY_SCALE = 0.1;

/**
 * `test` with the monitoring config answered for every spec: no API runs in this suite, and the
 * app asks `/api/monitoring/config` once after start-up. The stub says "no Sentry DSN", so the
 * SDK is never loaded and nothing leaves the page. A spec that registers its own catch-all route
 * must `route.fallback()` (not `continue()`) for requests it does not handle, so this stub applies.
 *
 * It also scales the mock APIs' simulated latency with the option `mockLatencyScale` (0.1 by
 * default). A spec about a loading state or a layout shift while data arrives needs the real
 * latency: `test.use({ mockLatencyScale: 1 })` at the top of the file. A spec that stores its own
 * scale after this one wins.
 */
export const test = base.extend<{ mockLatencyScale: number }>({
  mockLatencyScale: [FAST_LATENCY_SCALE, { option: true }],
  page: async ({ page, mockLatencyScale }, use) => {
    await page.route('**/api/monitoring/config', (route) =>
      route.fulfill({ json: { dsn: null, environment: 'test', release: null } }),
    );
    if (mockLatencyScale !== 1) {
      await page.addInitScript(
        ([key, value]) => {
          try {
            if (localStorage.getItem(key) === null) {
              localStorage.setItem(key, value);
            }
          } catch {
            // Storage is blocked here (an opaque origin, a sandboxed frame): the real latency stays.
          }
        },
        [LATENCY_SCALE_KEY, String(mockLatencyScale)] as const,
      );
    }
    await use(page);
  },
});

export { expect };
