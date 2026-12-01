/** The article a public highlights page is about: as saved, never the stored copy. */
export interface PublicHighlightsLink {
  title: string;
  /** The original address as saved. */
  url: string;
  host: string;
  /** Reading minutes when a copy exists. */
  minutes: number | null;
  /** `/api/public/highlights/:token/favicon` when a favicon was captured. */
  faviconPath: string | null;
}
