import { LINKS_SCOPE } from '../../../features/links/models/links-scope.const';
import { SIDEBAR_HIGHLIGHTS_ID } from './sidebar-highlights-id.const';
import { SIDEBAR_RECENT_ID } from './sidebar-recent-id.const';
import { SIDEBAR_REMINDERS_ID } from './sidebar-reminders-id.const';
import { SIDEBAR_TODAY_ID } from './sidebar-today-id.const';
import { SIDEBAR_TRASH_ID } from './sidebar-trash-id.const';

/**
 * Translation key of the short reason each fixed sidebar row shows while a folder row is dragged
 * over it, by the row's id (`data-ui-tree-id`). Only these rows are named: every other row of the
 * folder tree is a valid target.
 */
export const FOLDER_NO_DROP_REASON_KEYS: Readonly<Record<string, string>> = {
  [LINKS_SCOPE.All]: 'shell.sidebar.folderDrag.noDrop.all',
  [LINKS_SCOPE.Unsorted]: 'shell.sidebar.folderDrag.noDrop.unsorted',
  [LINKS_SCOPE.Favorites]: 'shell.sidebar.folderDrag.noDrop.favorites',
  [SIDEBAR_HIGHLIGHTS_ID]: 'shell.sidebar.folderDrag.noDrop.highlights',
  [SIDEBAR_RECENT_ID]: 'shell.sidebar.folderDrag.noDrop.recent',
  [SIDEBAR_REMINDERS_ID]: 'shell.sidebar.folderDrag.noDrop.reminders',
  // Today holds the due reminders: the same hint.
  [SIDEBAR_TODAY_ID]: 'shell.sidebar.folderDrag.noDrop.reminders',
  [SIDEBAR_TRASH_ID]: 'shell.sidebar.folderDrag.noDrop.trash',
};
