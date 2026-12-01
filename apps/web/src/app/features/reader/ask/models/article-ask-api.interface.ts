import type { ArticleAskEvent, ArticleAskRequest } from '@shelfmark/contracts';
import type { Observable } from 'rxjs';

/**
 * Seam for "Ask about this article" (`ARTICLE_ASK_ENDPOINT`, ADR 0063 section 5): one question about
 * the stored copy of an own link, answered as a stream of events. Unsubscribing stops the answer.
 * A non-2xx answer errors with an `HttpErrorResponse` (400 invalid, 404 unknown link, 409 no stored
 * copy, 429 too many requests, 401 signed out); every other outcome is an event.
 */
export interface ArticleAskApi {
  ask(linkId: string, request: ArticleAskRequest): Observable<ArticleAskEvent>;
}
