import { inject, Service, signal } from '@angular/core';
import { STORAGE_KEY } from '../../../../core/storage/models/storage-key.const';
import { SafeStorage } from '../../../../core/storage/safe-storage.service';

const DISMISSED = '1';

/**
 * The Reader's one-line hint "Select any text to highlight it or add a note": shown above an
 * article that has no highlights until it is closed or the first highlight is made, then never
 * again on this device (`localStorage`, scope `Device`: how Reader works does not change with the
 * account). Blocked storage: closed for this visit only.
 */
@Service()
export class HighlightHint {
  private readonly storage = inject(SafeStorage);
  private readonly closed = signal(
    this.storage.getString(STORAGE_KEY.HighlightHintDismissed) === DISMISSED,
  );

  /** Closed (by the person, or by a first highlight). */
  readonly dismissed = this.closed.asReadonly();

  dismiss(): void {
    if (this.closed()) {
      return;
    }
    this.closed.set(true);
    this.storage.set(STORAGE_KEY.HighlightHintDismissed, DISMISSED);
  }
}
