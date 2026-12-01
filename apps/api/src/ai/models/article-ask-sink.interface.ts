import type { ArticleAskEvent } from './article-ask-event.type';

/** Where the article ask service writes its events (the SSE response; a fake in unit specs). */
export interface ArticleAskSink {
  /** `true` once the client went away or the stream ended; later sends are ignored. */
  readonly closed: boolean;
  send(event: ArticleAskEvent): void;
  /** Called once when the client goes away before the stream ended. */
  onAbort(listener: () => void): void;
}
