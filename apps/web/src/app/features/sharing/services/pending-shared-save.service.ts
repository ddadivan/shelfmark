import { inject, Injector, Service } from '@angular/core';
import { SHARE_TOKEN_PATTERN } from '@shelfmark/contracts';
import { AuthStore } from '../../../core/auth/auth.store';
import { SessionScope } from '../../../core/auth/session-scope.service';
import { SafeSessionStorage } from '../../../core/storage/safe-session-storage.service';
import { STORAGE_KEY } from '../../../core/storage/models/storage-key.const';
import { SharedSave } from './shared-save.service';

/** How long a chosen save waits for the sign-in. */
export const PENDING_TTL_MS = 10 * 60_000;

/**
 * A guest who chose "Save to my shelf" signs in first (ADR 0063 section 4): the page's token waits
 * in `sessionStorage` (`STORAGE_KEY.PendingSharedSave`) and is saved once, right after sign-in, by
 * whichever of the shared page and the app shell shows first. The entry is removed when the save
 * ends, whether it worked or not, so it never runs twice. Only a well-formed token is kept, for at
 * most `PENDING_TTL_MS` (one sign-in round trip); sign-out and leaving the sign-in page without
 * signing in forget it.
 */
@Service()
export class PendingSharedSave {
  private readonly storage = inject(SafeSessionStorage);
  private readonly auth = inject(AuthStore);
  // Looked up when a save is due, so the shell never needs the shared-highlights API otherwise.
  private readonly injector = inject(Injector);
  private resuming: Promise<void> | null = null;

  constructor() {
    inject(SessionScope).onEnd(() => this.clear());
  }

  /** Remembers `token` across the sign-in round trip. */
  remember(token: string): void {
    if (SHARE_TOKEN_PATTERN.test(token)) {
      this.storage.set(STORAGE_KEY.PendingSharedSave, JSON.stringify({ token, ts: Date.now() }));
    }
  }

  /** The waiting token; `null` when none, expired or not a token (the entry is then removed). */
  token(): string | null {
    const raw = this.storage.getString(STORAGE_KEY.PendingSharedSave);
    if (raw === null) return null;
    try {
      const entry: unknown = JSON.parse(raw);
      if (typeof entry === 'object' && entry !== null) {
        const { token, ts } = entry as { token?: unknown; ts?: unknown };
        if (
          typeof token === 'string' &&
          SHARE_TOKEN_PATTERN.test(token) &&
          typeof ts === 'number' &&
          Date.now() - ts >= 0 &&
          Date.now() - ts <= PENDING_TTL_MS
        ) {
          return token;
        }
      }
    } catch {
      // Not ours: dropped below.
    }
    this.clear();
    return null;
  }

  /** Forgets the waiting save. */
  clear(): void {
    this.storage.remove(STORAGE_KEY.PendingSharedSave);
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
