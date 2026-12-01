import { inject, Injector, Service } from '@angular/core';
import { SHARE_TOKEN_PATTERN } from '@shelfmark/contracts';
import { AuthStore } from '../../../core/auth/auth.store';
import { SafeSessionStorage } from '../../../core/storage/safe-session-storage.service';
import { STORAGE_KEY } from '../../../core/storage/models/storage-key.const';
import { SharedSave } from './shared-save.service';

/**
 * A guest who chose "Save to my shelf" signs in first (ADR 0063 section 4): the page's token waits
 * in `sessionStorage` (`STORAGE_KEY.PendingSharedSave`) and is saved once, right after sign-in, by
 * whichever of the shared page and the app shell shows first. The entry is removed when the save
 * ends, whether it worked or not, so it never runs twice. Only a well-formed token is kept.
 */
@Service()
export class PendingSharedSave {
  private readonly storage = inject(SafeSessionStorage);
  private readonly auth = inject(AuthStore);
  // Looked up when a save is due, so the shell never needs the shared-highlights API otherwise.
  private readonly injector = inject(Injector);
  private resuming: Promise<void> | null = null;

  /** Remembers `token` across the sign-in round trip. */
  remember(token: string): void {
    if (SHARE_TOKEN_PATTERN.test(token)) {
      this.storage.set(STORAGE_KEY.PendingSharedSave, token);
    }
  }

  /** The waiting token, `null` when none (or one that is not a token). */
  token(): string | null {
    const stored = this.storage.getString(STORAGE_KEY.PendingSharedSave);
    return stored !== null && SHARE_TOKEN_PATTERN.test(stored) ? stored : null;
  }

  /**
   * Saves the waiting page when the person is signed in, then forgets it. Does nothing for a guest
   * (the entry stays for after sign-in) or without an entry. `name` is the sender's first name when
   * the caller knows it (the shared page does).
   */
  resume(name: string | null = null): Promise<void> {
    // The shared page and the shell may both ask in one go: one save, one removal.
    this.resuming ??= this.run(name).finally(() => (this.resuming = null));
    return this.resuming;
  }

  private async run(name: string | null): Promise<void> {
    await this.auth.ensureLoaded();
    const token = this.token();
    if (token === null || !this.auth.isSignedIn()) {
      if (token === null) this.storage.remove(STORAGE_KEY.PendingSharedSave);
      return;
    }
    try {
      await this.injector.get(SharedSave).save(token, name);
    } finally {
      this.storage.remove(STORAGE_KEY.PendingSharedSave);
    }
  }
}
