import { inject } from '@angular/core';
import type { CanActivateChildFn, CanDeactivateFn } from '@angular/router';
import { UnsavedDialogs } from './unsaved-dialogs.service';

/**
 * On the signed-in shell (`canActivateChild` and `canDeactivate`): a navigation under an open form
 * dialog with input asks "Discard changes?" first (`UnsavedDialogs`).
 */
export const unsavedDialogsGuard: CanActivateChildFn & CanDeactivateFn<unknown> = () =>
  inject(UnsavedDialogs).canNavigate();
