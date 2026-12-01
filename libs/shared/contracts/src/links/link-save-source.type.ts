import type { LINK_SAVE_SOURCE } from './link-save-source.const';

export type LinkSaveSource = (typeof LINK_SAVE_SOURCE)[keyof typeof LINK_SAVE_SOURCE];
