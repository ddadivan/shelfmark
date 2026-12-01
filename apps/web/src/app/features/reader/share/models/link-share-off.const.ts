import type { LinkShareResponse } from '@shelfmark/contracts';

/** The share of an article that is not shared: what `GET` answers, and what a stop leaves. */
export const LINK_SHARE_OFF: LinkShareResponse = {
  enabled: false,
  token: null,
  path: null,
  highlightIds: [],
  showNotes: true,
  showName: true,
  showDigest: false,
  updatedAt: null,
};
