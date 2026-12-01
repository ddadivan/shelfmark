import type { NextFunction, Request, Response } from 'express';
import { PUBLIC_HIGHLIGHTS_HEADERS } from './models/public-highlights-headers.const';

/** Mount path of the middleware (the global prefix is not part of an Express mount path). */
export const PUBLIC_HIGHLIGHTS_MOUNT = '/api/public/highlights';

/**
 * Sets the noindex and no-store headers on everything under `/api/public/highlights`, before any
 * guard or handler runs, so a 404 or a 429 carries them too. The favicon's 200 then replaces
 * `Cache-Control` with its own `private, no-cache` and ETag.
 */
export function publicHighlightsHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  for (const [name, value] of Object.entries(PUBLIC_HIGHLIGHTS_HEADERS)) {
    res.setHeader(name, value);
  }
  next();
}
