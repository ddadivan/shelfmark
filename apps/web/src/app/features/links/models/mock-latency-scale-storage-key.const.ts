/**
 * `localStorage` key of a multiplier for the mock APIs' latency (`MOCK_LATENCY_MS`; mock builds
 * only, a missing or invalid value is 1). The e2e suite holds a page's loading state with a large
 * value (`layout-shift-reload`): the in-app skeleton stays up until the test moves its clock; the
 * other specs shorten it with a small one, so they do not wait for latency they do not check.
 */
export const MOCK_LATENCY_SCALE_STORAGE_KEY = 'sm-mock-latency-scale';
