import type { HighlightOrigin } from '../highlights/highlight-origin.type';

/** A highlight in the JSON export (the person's own text and notes). */
export interface ExportHighlight {
  text: string;
  note: string | null;
  origin: HighlightOrigin;
  fromName: string | null;
  anchored: boolean;
  createdAt: string;
}
