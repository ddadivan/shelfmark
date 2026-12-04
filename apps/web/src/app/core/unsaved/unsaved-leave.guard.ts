import type { CanDeactivateFn } from '@angular/router';
import type { LeavablePage } from './models/leavable-page.interface';

/**
 * `canDeactivate` of a page that may hold unsaved input: the page decides (usually through
 * `UnsavedChanges.canDiscard`), so a navigation with nothing unsaved goes through at once.
 */
export const unsavedLeaveGuard: CanDeactivateFn<LeavablePage> = (page) => page.canLeave();
