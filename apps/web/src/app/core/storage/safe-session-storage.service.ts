import { DOCUMENT } from '@angular/common';
import { inject, Service } from '@angular/core';

/**
 * The door to `sessionStorage`, guarded like `SafeStorage`: storage may be missing, blocked or
 * full, and every access then gives the fallback instead of throwing. For what only this tab's
 * round trip needs (a choice made before sign-in), never for a setting.
 */
@Service()
export class SafeSessionStorage {
  private readonly document = inject(DOCUMENT);

  /** The raw string, or `null` when absent or unreadable. */
  getString(key: string): string | null {
    try {
      return this.document.defaultView?.sessionStorage.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  /** Whether the value was stored. */
  set(key: string, value: string): boolean {
    try {
      const storage = this.document.defaultView?.sessionStorage;
      if (!storage) {
        return false;
      }
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  remove(key: string): void {
    try {
      this.document.defaultView?.sessionStorage.removeItem(key);
    } catch {
      // Blocked storage holds nothing to remove.
    }
  }
}
