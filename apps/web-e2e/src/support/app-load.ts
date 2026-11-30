/**
 * The wait for the first thing a page draws after a full load (a card, a heading). The app
 * starts from nothing on every `page.goto`; on the dev server that is many module requests, and
 * with four workers loading at once the default 5 s is not enough, while the production build the
 * CI serves needs a fraction of it. A wait on the condition, so it returns as soon as it holds.
 */
export const APP_LOAD_WAIT = { timeout: 20_000 } as const;
