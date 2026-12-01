/** Why a share request failed, for the one line the dialog says. */
export const LINK_SHARE_FAILURE = {
  /** The share could not be read. */
  Load: 'load',
  /** A change did not reach the server. */
  Save: 'save',
  /** At the per-user cap of shared articles. */
  Limit: 'limit',
  /** Demo accounts cannot share. */
  Demo: 'demo',
} as const;
