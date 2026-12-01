import type { LINK_SHARE_FAILURE } from './link-share-failure.const';

export type LinkShareFailure = (typeof LINK_SHARE_FAILURE)[keyof typeof LINK_SHARE_FAILURE];
