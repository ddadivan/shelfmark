import type { LinkSaveFolder } from './link-save-folder.type';
import type { LinkSaveRules } from './link-save-rules.type';

/** What a save may do on its own, decided by where it came from (`linkSavePolicy`). */
export interface LinkSavePolicy {
  /** Which part of the user's domain rules applies. */
  rules: LinkSaveRules;
  /** An AI job may be enqueued (still subject to the user's AI settings and allowance). */
  ai: boolean;
  /** `unsorted` ignores the request's and the rules' folder. */
  folder: LinkSaveFolder;
}
