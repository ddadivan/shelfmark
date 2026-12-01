import type { SELECTION_FAILURE } from './selection-failure.const';

/** One of `SELECTION_FAILURE`. */
export type SelectionFailure = (typeof SELECTION_FAILURE)[keyof typeof SELECTION_FAILURE];
