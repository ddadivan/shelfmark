import { HIGHLIGHT_ORIGIN, type Highlight, type HighlightOrigin } from '@shelfmark/contracts';
import type { Highlight as HighlightRow } from '../../generated/prisma/client';

/** A stored origin as the client sees it; anything past the CHECK reads as `received` (read-only). */
export function toHighlightOrigin(value: string): HighlightOrigin {
  return value === HIGHLIGHT_ORIGIN.Own ? HIGHLIGHT_ORIGIN.Own : HIGHLIGHT_ORIGIN.Received;
}

/** Maps a row to the contract; `blockNumber` is derived on read from the copy (`null` = orphaned). */
export function toHighlight(row: HighlightRow, blockNumber: number | null): Highlight {
  return {
    id: row.id,
    linkId: row.linkId,
    text: row.text,
    note: row.note,
    origin: toHighlightOrigin(row.origin),
    fromName: row.fromName,
    anchored: row.anchored,
    startOffset: row.startOffset,
    endOffset: row.endOffset,
    blockNumber: row.anchored ? blockNumber : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** The note as stored: trimmed, blank = none. */
export function normalizeNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}
