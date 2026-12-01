import type { LINK_SAVE_FOLDER } from './link-save-folder.const';

export type LinkSaveFolder = (typeof LINK_SAVE_FOLDER)[keyof typeof LINK_SAVE_FOLDER];
