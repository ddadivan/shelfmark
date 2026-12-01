import { LINK_SHARE_PAGE_PREFIX, type LinkShareResponse } from '@shelfmark/contracts';
import type { LinkShareRow } from './models/link-share-row.interface';

/** The owner's view of an article's share; `null` = no share (the defaults a new one starts with). */
export function toLinkShareResponse(
  row: LinkShareRow | null,
  highlightIds: string[],
): LinkShareResponse {
  if (row === null) {
    return {
      enabled: false,
      token: null,
      path: null,
      highlightIds: [],
      showNotes: true,
      showName: true,
      showDigest: false,
      updatedAt: null,
    };
  }
  return {
    enabled: true,
    token: row.token,
    path: `${LINK_SHARE_PAGE_PREFIX}${row.token}`,
    highlightIds,
    showNotes: row.showNotes,
    showName: row.showName,
    showDigest: row.showDigest,
    updatedAt: row.updatedAt.toISOString(),
  };
}
