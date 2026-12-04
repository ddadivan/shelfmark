import { inject, Service } from '@angular/core';
import { Router } from '@angular/router';
import { PIN_KIND, SAVED_VIEW_LIMIT, type SavedViewResponse } from '@shelfmark/contracts';
import {
  DIALOG_SIZE,
  DialogService,
  TOAST_DURATION_MS,
  TOAST_KIND,
  ToastService,
} from '@shelfmark/ui';
import { DIALOG_FIRST_FIELD } from '../../../models/dialog-first-field.const';
import { VIEW_OUTCOME } from '../../../stores/models/view-outcome.const';
import { PinsStore } from '../../../stores/pins.store';
import { SavedViewsStore } from '../../../stores/saved-views.store';
import { PinActionsService } from '../../pins/services/pin-actions.service';
import { AiSettingsStore } from '../../ai/services/ai-settings.store';
import type { LinksFilter } from '../../links/models/links-filter.type';
import type { ViewNameDialogData } from '../models/view-name-dialog-data.interface';
import { LINKS_SCOPE } from '../../links/models/links-scope.const';
import { feedAllNavigation, savedQueryOf, viewNavigationOnFeed } from '../utils/feed-views';
import { normalizeViewQuery, viewQueryOf } from '../utils/saved-view-query';
import { NewViewDialogComponent } from '../components/new-view-dialog/new-view-dialog.component';
import { ViewNameDialogComponent } from '../components/view-name-dialog/view-name-dialog.component';
import { NEW_VIEW_FOCUS } from '../models/new-view-focus.const';
import type { NewViewDialogData } from '../models/new-view-dialog-data.interface';
import { Translate } from '../../../core/i18n/translate.service';

/**
 * What a user can do with saved views: apply one (or "All"), save the current filter as a view (the new view dialog),
 * edit one in the same dialog (Edit view…), pin it to the sidebar or unpin it, rename, delete
 * (after a confirmation) and move one left or right. Dialogs, texts and toasts live
 * here, so components only call. Save waits for the server inside its dialog; rename, delete and
 * move change the chips at once and roll back with a toast when the request fails.
 */
@Service()
export class SavedViewActionsService {
  private readonly store = inject(SavedViewsStore);
  private readonly ai = inject(AiSettingsStore);
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly pins = inject(PinsStore);
  private readonly pinActions = inject(PinActionsService);
  private readonly translate = inject(Translate);

  /** "All": the feed the chips sit on, with no type and no search (its own tags kept). */
  async applyAll(
    filter: LinksFilter = { scope: LINKS_SCOPE.All },
    views: readonly SavedViewResponse[] = this.store.items(),
  ): Promise<void> {
    const { commands, queryParams } = feedAllNavigation(filter, views);
    await this.router.navigate(commands, { queryParams });
  }

  /**
   * Applies the view through the router: on All links its own scope route, anywhere else inside
   * the feed it is opened on (#335).
   */
  async apply(
    view: SavedViewResponse,
    filter: LinksFilter = { scope: LINKS_SCOPE.All },
    views: readonly SavedViewResponse[] = this.store.items(),
  ): Promise<void> {
    if (!view.available) {
      this.toasts.show({
        kind: TOAST_KIND.Info,
        title: this.translate.t('views.unavailable.title'),
        detail: this.translate.t('views.unavailable.detail', { name: view.name }),
      });
      return;
    }
    const { commands, queryParams } = viewNavigationOnFeed(view, filter, views);
    await this.router.navigate(commands, { queryParams });
  }

  /**
   * Opens the new view dialog on the feed's current filter and saves what the user settles on as a
   * new view at the end. Resolves with the id of the new view (the caller moves focus to its chip),
   * or `null` when nothing was saved.
   */
  async saveCurrent(filter: LinksFilter): Promise<string | null> {
    if (this.store.atLimit()) {
      this.limitToast();
      return null;
    }
    const query = normalizeViewQuery(savedQueryOf(filter, viewQueryOf(filter)));
    let saved = '';
    let createdId: string | null = null;
    const ref = this.dialogs.open<NewViewDialogComponent, boolean, NewViewDialogData>(
      NewViewDialogComponent,
      {
        size: DIALOG_SIZE.Md,
        // Back asks "Discard changes?" first (`unsavedDialogsGuard`).
        closeOnNavigation: false,
        autoFocus: this.ai.isOn() ? NEW_VIEW_FOCUS.Phrase : NEW_VIEW_FOCUS.FirstRow,
        data: {
          query,
          submit: async (name, chosen, icon) => {
            const { outcome, view } = await this.store.create(name, chosen, icon);
            saved = name;
            if (outcome === VIEW_OUTCOME.Done) {
              createdId = view?.id ?? null;
              return null;
            }
            if (outcome === VIEW_OUTCOME.Limit) {
              return 'views.create.limit';
            }
            return outcome === VIEW_OUTCOME.Missing
              ? 'views.create.missing'
              : 'views.create.failed';
          },
        },
      },
    );
    if (await ref.result) {
      this.toasts.show({
        kind: TOAST_KIND.Success,
        title: this.translate.t('views.created.title'),
        detail: saved,
      });
      return createdId;
    }
    return null;
  }

  /**
   * Edit view… (Shelf 13-views): the new view dialog on the view's own filter, name and icon; Save
   * replaces them (`PATCH /api/views/:id`). The dialog stays open with the error when it fails.
   */
  async edit(view: SavedViewResponse): Promise<void> {
    const ref = this.dialogs.open<NewViewDialogComponent, boolean, NewViewDialogData>(
      NewViewDialogComponent,
      {
        size: DIALOG_SIZE.Md,
        // Back asks "Discard changes?" first (`unsavedDialogsGuard`).
        closeOnNavigation: false,
        autoFocus: NEW_VIEW_FOCUS.FirstRow,
        data: {
          query: view.query,
          edit: { name: view.name, icon: view.icon },
          submit: async (name, query, icon) => {
            const { outcome } = await this.store.edit(view.id, { name, query, icon });
            if (outcome === VIEW_OUTCOME.Done) {
              return null;
            }
            return outcome === VIEW_OUTCOME.Missing ? 'views.edit.missing' : 'views.edit.failed';
          },
        },
      },
    );
    if (await ref.result) {
      this.toasts.show({ kind: TOAST_KIND.Success, title: this.translate.t('views.edited.title') });
    }
  }

  /** Whether the view is pinned to the sidebar. */
  pinned(view: SavedViewResponse): boolean {
    return this.pins.has(PIN_KIND.View, view.id);
  }

  /** "Pin to sidebar" / "Unpin from sidebar" (pins share the cap of folders and links). */
  async togglePin(view: SavedViewResponse): Promise<void> {
    await this.pins.load();
    if (this.pinned(view)) {
      await this.pinActions.unpinView(view);
    } else {
      await this.pinActions.pinView(view);
    }
  }

  async rename(view: SavedViewResponse): Promise<void> {
    await this.dialogs.open<ViewNameDialogComponent, boolean, ViewNameDialogData>(
      ViewNameDialogComponent,
      {
        size: DIALOG_SIZE.Sm,
        autoFocus: DIALOG_FIRST_FIELD,
        data: {
          name: view.name,
          submit: (name) => {
            void this.store.rename(view.id, name).then((done) => {
              if (!done) {
                this.failToast('views.renameFailed.title', view.name);
              }
            });
            return Promise.resolve(null);
          },
        },
      },
    ).result;
  }

  async delete(view: SavedViewResponse): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.translate.t('views.deleteConfirm.title', { name: view.name }),
      message: this.translate.t('views.deleteConfirm.message'),
      confirmLabel: this.translate.t('views.deleteConfirm.confirm'),
      cancelLabel: this.translate.t('views.deleteConfirm.cancel'),
      closeLabel: this.translate.t('views.deleteConfirm.close'),
      destructive: true,
    });
    if (!confirmed) {
      return;
    }
    if (await this.store.remove(view.id)) {
      this.toasts.show({
        kind: TOAST_KIND.Success,
        title: this.translate.t('views.deleted.title'),
        detail: view.name,
      });
    } else {
      this.failToast('views.deleteFailed.title', view.name);
    }
  }

  /** Moves the view one place left (`-1`) or right (`1`). */
  async move(view: SavedViewResponse, step: -1 | 1): Promise<void> {
    const from = this.store.items().findIndex((item) => item.id === view.id);
    if (from < 0) {
      return;
    }
    if (!(await this.store.move(view.id, from + step))) {
      this.failToast('views.moveFailed.title', view.name);
    }
  }

  private limitToast(): void {
    this.toasts.show({
      kind: TOAST_KIND.Warn,
      title: this.translate.t('views.limit.title'),
      detail: this.translate.t('views.limit.detail', { max: String(SAVED_VIEW_LIMIT.PerUserMax) }),
      duration: TOAST_DURATION_MS.Limit,
    });
  }

  private failToast(key: string, name: string): void {
    this.toasts.show({ kind: TOAST_KIND.Danger, title: this.translate.t(key), detail: name });
  }
}
