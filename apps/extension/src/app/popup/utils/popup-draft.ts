import { POPUP_DRAFT_KEY } from '../models/popup-draft-key.const';
import { POPUP_DRAFT_MAX_AGE_MS } from '../models/popup-draft-max-age-ms.const';
import type { PopupDraft } from '../models/popup-draft.interface';

function isDraft(value: unknown): value is PopupDraft {
  if (typeof value !== 'object' || value === null) return false;
  const draft = value as Record<string, unknown>;
  return (
    typeof draft['url'] === 'string' &&
    typeof draft['note'] === 'string' &&
    Array.isArray(draft['tags']) &&
    draft['tags'].every((tag) => typeof tag === 'string') &&
    (draft['folderId'] === null || typeof draft['folderId'] === 'string') &&
    (draft['newFolderName'] === null || typeof draft['newFolderName'] === 'string') &&
    typeof draft['savedAt'] === 'number'
  );
}

/** The unsaved form of `url` (without its #fragment), when one is kept and not too old. */
export function readPopupDraft(url: string, now = Date.now()): PopupDraft | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(POPUP_DRAFT_KEY) ?? 'null');
    if (!isDraft(parsed)) return null;
    if (now - parsed.savedAt > POPUP_DRAFT_MAX_AGE_MS) {
      clearPopupDraft();
      return null;
    }
    return parsed.url === url ? parsed : null;
  } catch {
    return null;
  }
}

/** Keeps the form of one page (the newest replaces any other; storage failures are ignored). */
export function writePopupDraft(draft: PopupDraft): void {
  try {
    localStorage.setItem(POPUP_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Private mode or blocked storage: the form is simply not kept.
  }
}

/** Forgets the kept form (after a save, or when the page turned out to be saved already). */
export function clearPopupDraft(): void {
  try {
    localStorage.removeItem(POPUP_DRAFT_KEY);
  } catch {
    // Nothing to forget.
  }
}
