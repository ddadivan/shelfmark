import { MOCK_LATENCY_SCALE_STORAGE_KEY } from './mock-latency-scale-storage-key.const';

/** The stored latency multiplier (1 when absent, blocked or not a number from 1 up). */
function latencyScale(): number {
  try {
    const stored = Number(globalThis.localStorage?.getItem(MOCK_LATENCY_SCALE_STORAGE_KEY));
    return Number.isFinite(stored) && stored >= 1 ? stored : 1;
  } catch {
    return 1;
  }
}

const SCALE = latencyScale();

/** Simulated network latency of the mock APIs, in milliseconds (times the stored multiplier). */
export const MOCK_LATENCY_MS: Readonly<Record<'Preview' | 'Create' | 'List', number>> = {
  Preview: 700 * SCALE,
  Create: 400 * SCALE,
  List: 150 * SCALE,
};
