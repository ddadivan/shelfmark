import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TOAST_KIND, ToastService } from '@shelfmark/ui';
import { firstValueFrom } from 'rxjs';
import { Translate } from '../../../core/i18n/translate.service';
import { APP_PATH } from '../../../models/app-path.const';
import { PREVIEW_QUERY_PARAM } from '../../../models/preview-query-param.const';
import { SHARED_SAVE_FAILURE } from '../models/shared-save-failure.const';
import type { SharedSaveFailure } from '../models/shared-save-failure.type';
import type { SharedSaveResult } from '../models/shared-save-result.interface';
import { SHARED_HIGHLIGHTS_API } from '../models/shared-highlights-api.const';

function failureOf(error: unknown): SharedSaveFailure {
  if (error instanceof HttpErrorResponse) {
    if (error.status === HttpStatusCode.NotFound) return SHARED_SAVE_FAILURE.NotShared;
    if (error.status === HttpStatusCode.Conflict) return SHARED_SAVE_FAILURE.Full;
  }
  return SHARED_SAVE_FAILURE.Failed;
}

/**
 * "Save to my shelf" of a shared highlights page (ADR 0063 section 4): one request at a time,
 * the toast ("Saved to Unsorted with Sam's 2 highlights · Open", or why not) and the result the
 * page shows as "Saved". The server decides what is new: a link the person already has gets the
 * highlights added and is not saved twice.
 */
@Service()
export class SharedSave {
  private readonly api = inject(SHARED_HIGHLIGHTS_API);
  private readonly toasts = inject(ToastService);
  private readonly translate = inject(Translate);
  private readonly router = inject(Router);
  private running: Promise<SharedSaveResult | null> | null = null;

  /** True while the request is on its way. */
  readonly saving = signal(false);
  /** The last successful save in this tab. */
  readonly result = signal<SharedSaveResult | null>(null);

  /** Saves the page of `token`; `name` is the sender's first name when the page shows it. */
  save(token: string, name: string | null): Promise<SharedSaveResult | null> {
    this.running ??= this.run(token, name).finally(() => {
      this.running = null;
      this.saving.set(false);
    });
    return this.running;
  }

  private async run(token: string, name: string | null): Promise<SharedSaveResult | null> {
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(this.api.save(token));
      const result: SharedSaveResult = { ...saved, token };
      this.result.set(result);
      this.toasts.show({
        kind: TOAST_KIND.Success,
        title: this.savedTitle(result, name),
        action: {
          label: this.translate.t('sharedHighlights.saved.open'),
          run: () => void this.open(result.linkId),
        },
      });
      return result;
    } catch (error) {
      this.toasts.show({
        kind: TOAST_KIND.Danger,
        title: this.translate.t(`sharedHighlights.saveFailed.${failureOf(error)}`),
      });
      return null;
    }
  }

  private savedTitle(result: SharedSaveResult, name: string | null): string {
    const params = { name: name ?? '' };
    const who = name === null || name === '' ? 'anonymous' : 'named';
    if (result.added === 0) {
      return this.translate.t(
        result.created ? 'sharedHighlights.saved.plain' : 'sharedHighlights.saved.already',
      );
    }
    return this.translate.plural(
      `sharedHighlights.saved.${result.created ? 'new' : 'existing'}.${who}`,
      result.added,
      params,
    );
  }

  private open(linkId: string): Promise<boolean> {
    return this.router.navigate(['/', APP_PATH.Links], {
      queryParams: { [PREVIEW_QUERY_PARAM]: linkId },
    });
  }
}
