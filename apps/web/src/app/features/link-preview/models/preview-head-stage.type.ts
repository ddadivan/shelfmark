import type { PREVIEW_HEAD_STAGE } from './preview-head-stage.const';

/** One of `PREVIEW_HEAD_STAGE`. */
export type PreviewHeadStage = (typeof PREVIEW_HEAD_STAGE)[keyof typeof PREVIEW_HEAD_STAGE];
