import { HIGHLIGHT_LIMIT } from '@shelfmark/contracts';

/** A page of the Highlights page: articles or highlights per request (half the API's maximum). */
export const HIGHLIGHTS_PAGE_LIMIT = Math.floor(HIGHLIGHT_LIMIT.ListPageMax / 2);
