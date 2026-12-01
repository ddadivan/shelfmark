/** Where a highlight came from: the person's own selection, or a copy saved from a shared link. */
export const HIGHLIGHT_ORIGIN = {
  Own: 'own',
  /** Saved from a share (`from_name` says who); read-only for the recipient, Remove works. */
  Received: 'received',
} as const;
