import type { SHARED_SAVE_FAILURE } from './shared-save-failure.const';

export type SharedSaveFailure = (typeof SHARED_SAVE_FAILURE)[keyof typeof SHARED_SAVE_FAILURE];
