/** The link a listed highlight belongs to, enough for a card header. */
export interface HighlightLinkRef {
  id: string;
  title: string;
  host: string;
  /** Path of the stored favicon, `null` when none. */
  faviconUrl: string | null;
}
