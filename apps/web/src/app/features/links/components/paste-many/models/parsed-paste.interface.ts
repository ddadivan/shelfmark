/** What `parsePastedLinks` found in a pasted text. */
export interface ParsedPaste {
  /** Distinct http(s) links in the order they appear (bare domains get `https://`), at most `LINK_LIMIT.BatchMax`. */
  readonly links: readonly string[];
  /** Lines that held no link, trimmed and shortened, listed under the link list on request (at most `PASTE_SKIPPED_MAX`). */
  readonly skipped: readonly string[];
  /** Every non-empty line without a link, also those past the `skipped` list's limit. */
  readonly skippedCount: number;
  /** Distinct links past the limit: they are left out (bigger lists belong to Import). */
  readonly overflow: number;
  /** Distinct links found before the limit was applied (`links.length + overflow`). */
  readonly found: number;
}
