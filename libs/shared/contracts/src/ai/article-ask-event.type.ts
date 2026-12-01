import type { ArticleAskCiteEvent } from './article-ask-cite-event.interface';
import type { AskDoneEvent } from './ask-done-event.interface';
import type { AskErrorEvent } from './ask-error-event.interface';
import type { AskMetaEvent } from './ask-meta-event.interface';
import type { AskTextEvent } from './ask-text-event.interface';

/**
 * Any event of the `POST /api/links/:id/ask` stream (ADR 0063 section 5), narrowed by `type`: the
 * `AskEvent` shapes of Ask your shelf (`meta`, `text`, `done` with `sources: []`, `error`) with the
 * article citation `{ type: 'cite', block }` in place of the link citation, and no `activity` or
 * `links` events.
 */
export type ArticleAskEvent =
  AskMetaEvent | AskTextEvent | ArticleAskCiteEvent | AskDoneEvent | AskErrorEvent;
