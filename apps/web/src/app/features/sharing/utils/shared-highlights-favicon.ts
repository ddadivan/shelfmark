const PUBLIC_FAVICON = /^\/api\/public\/highlights\/[A-Za-z0-9_-]{22}\/favicon$/;

/** The favicon address of the page, only when it is the API's own public one. */
export function sharedHighlightsFavicon(path: string | null): string | undefined {
  return path !== null && PUBLIC_FAVICON.test(path) ? path : undefined;
}
