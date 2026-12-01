import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import type { SseParser } from '../models/sse-parser.interface';

/**
 * `POST` a JSON body and read the `text/event-stream` answer with `fetch` and a stream reader
 * (ADR 0052): no `EventSource`, so the question stays out of the URL and a reconnect never asks
 * twice. Same-origin credentials, like the API base interceptor. A non-2xx answer errors with an
 * `HttpErrorResponse` carrying the status (`fetch` bypasses the interceptors, so the caller maps a
 * 429 to the rate-limit line and a 401 to the session end); unsubscribing aborts the request,
 * which stops the model. `parser` makes the events of the stream (Ask your shelf, Ask about this
 * article).
 */
export function fetchSseEvents<TRequest, TEvent>(
  url: string,
  request: TRequest,
  parser: () => SseParser<TEvent>,
  fetchFn: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Observable<TEvent> {
  return new Observable<TEvent>((subscriber) => {
    const controller = new AbortController();
    const run = async (): Promise<void> => {
      const response = await fetchFn(url, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(request),
        signal: controller.signal,
      });
      if (!response.ok || response.body === null) {
        subscriber.error(new HttpErrorResponse({ status: response.status, url }));
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const sse = parser();
      for (;;) {
        const { done, value } = await reader.read();
        const events = done
          ? [...sse.push(decoder.decode()), ...sse.end()]
          : sse.push(decoder.decode(value, { stream: true }));
        for (const event of events) {
          subscriber.next(event);
        }
        if (done) {
          break;
        }
      }
      subscriber.complete();
    };
    run().catch((error: unknown) => {
      if (!controller.signal.aborted) {
        subscriber.error(error);
      }
    });
    return () => controller.abort();
  });
}
