import { HIGHLIGHT_LIMIT } from './highlight-limit.const';

/** Error messages of the highlights API, one place so the service, the tests and the web agree. */
export const HIGHLIGHT_ERROR_MESSAGE = {
  /** The one answer for a foreign, missing or trashed highlight or link. */
  NotFound: 'Highlight not found',
  /** 409: the copy changed under the reader (`slice(start, end) !== text`); reload the article. */
  Stale: 'The saved copy has changed. Reload the article.',
  /** 409: the range overlaps one of the person's own highlights of the link. */
  Overlap: 'This passage overlaps an existing highlight',
  /** 409: no stored copy to anchor on. */
  NoCopy: 'This link has no saved copy to highlight',
  /** Shown by the web on a received highlight (the API answers 404 to a note edit on it). */
  ReadOnly: 'This highlight was shared with you and cannot be edited',
  PerLink: `Highlight limit reached for this link (${HIGHLIGHT_LIMIT.PerLinkMax})`,
  PerUser: `Highlight limit reached (${HIGHLIGHT_LIMIT.PerUserMax})`,
} as const;
