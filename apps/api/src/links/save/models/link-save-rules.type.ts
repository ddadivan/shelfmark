import type { LINK_SAVE_RULES } from './link-save-rules.const';

export type LinkSaveRules = (typeof LINK_SAVE_RULES)[keyof typeof LINK_SAVE_RULES];
