import type { LinkKind } from '../links/link-kind.type';
import type { ExportDigest } from './export-digest.interface';
import type { ExportHighlight } from './export-highlight.interface';

/** A link in the JSON export. `folderPath` is `null` for a link without a folder. */
export interface ExportLink {
  url: string;
  title: string;
  kind: LinkKind;
  note: string | null;
  isFavorite: boolean;
  folderPath: string[] | null;
  tags: string[];
  /** The link's highlights in reading order (schema version 2); `[]` when none. */
  highlights: ExportHighlight[];
  /** The link's Digest (schema version 2); `null` when none. */
  digest: ExportDigest | null;
  lastOpenedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
