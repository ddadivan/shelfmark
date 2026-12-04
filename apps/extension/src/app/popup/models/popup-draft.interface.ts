/**
 * What the person typed or picked in the form for one page and did not save yet. Chrome closes
 * the popup on any click outside it, so the form comes back from this on the next open.
 */
export interface PopupDraft {
  /** The page address without its #fragment. */
  url: string;
  note: string;
  tags: string[];
  folderId: string | null;
  /** A folder named in the popup, created only on Save. */
  newFolderName: string | null;
  /** `Date.now()` of the last change; an old draft is dropped. */
  savedAt: number;
}
