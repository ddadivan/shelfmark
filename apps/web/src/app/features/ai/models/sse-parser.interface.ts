/** Incremental reader of a `text/event-stream` body (`utils/parse-sse.ts`); `T` is the event type. */
export interface SseParser<T> {
  /** Adds decoded text; answers the events completed by it, in order. */
  push(chunk: string): T[];
  /** The body ended: answers an event left without its blank line, if any. */
  end(): T[];
}
