import { LINK_SHARE_LIMIT } from './link-share-limit.const';

/** Error messages of the highlights share API. */
export const LINK_SHARE_ERROR_MESSAGE = {
  /** The one answer for a missing, malformed or revoked token, a trashed link, a share with no live picked highlight. */
  NotFound: 'Shared highlights not found',
  LimitReached: `Shared article limit reached (${LINK_SHARE_LIMIT.PerUserMax})`,
  DemoUser: 'Demo accounts cannot share highlights',
  /** 400: a share needs at least one picked highlight. */
  NoHighlights: 'Pick at least one highlight to share',
} as const;
