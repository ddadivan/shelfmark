import type { AskEvent, AskRequest } from '@shelfmark/contracts';
import type { Observable } from 'rxjs';
import { createAskSseParser } from '../utils/parse-sse';
import { fetchSseEvents } from './fetch-sse-events';

/**
 * `POST` an Ask question and read the `text/event-stream` answer (`fetchSseEvents`, ADR 0052). A
 * non-2xx answer (400, 401, 403, 429) errors with an `HttpErrorResponse` (`AskStore` maps a 429 to
 * the rate-limit line and a 401 to the session end); unsubscribing aborts the request, which stops
 * the model.
 */
export function fetchAskEvents(
  url: string,
  request: AskRequest,
  fetchFn?: typeof fetch,
): Observable<AskEvent> {
  return fetchSseEvents(url, request, createAskSseParser, fetchFn);
}
