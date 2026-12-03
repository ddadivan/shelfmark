import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { TOAST_KIND, ToastService, type ToastRef } from '@shelfmark/ui';

/** How long the "can't drop here" toast stays (ms). */
const REASON_TOAST_MS = 2500;

/**
 * The "can't drop here" toast of a drag (a link from the feed, a folder row of the sidebar): it
 * says why the place under the pointer takes nothing, once per place and drag. A new place replaces
 * the toast that is up. The toast region announces it, so nothing is spoken a second time.
 */
@Service()
export class NoDropToastService {
  private readonly transloco = inject(TranslocoService);
  private readonly toasts = inject(ToastService);

  /** The places already explained during this drag, and the toast that is up. */
  private readonly explained = new Set<string>();
  private toast: ToastRef | null = null;

  /** The pointer is over the place `id` that cannot take the drag: shows `reasonKey` once. */
  explain(id: string, reasonKey: string): void {
    if (this.explained.has(id)) {
      return;
    }
    this.explained.add(id);
    this.toast?.dismiss();
    this.toast = this.toasts.show({
      kind: TOAST_KIND.Info,
      title: this.transloco.translate(reasonKey),
      duration: REASON_TOAST_MS,
    });
  }

  /** A drag began or ended: the toast goes and the next drag explains the places again. */
  clear(): void {
    this.explained.clear();
    this.toast?.dismiss();
    this.toast = null;
  }
}
