import type {
  ArticleAskCiteEvent,
  AskDoneEvent,
  AskErrorEvent,
  AskMetaEvent,
  AskTextEvent,
} from '@shelfmark/contracts';

/**
 * Any event of the `POST /api/links/:id/ask` stream (ADR 0063 section 5), narrowed by `type`: the
 * `AskEvent` shapes of Ask your shelf (`meta`, `text`, `done` with `sources: []`, `error`) with the
 * article citation `{ type: 'cite', block }` in place of the link citation, and no `activity`,
 * `links`.
 */
export type ArticleAskEvent =
  AskMetaEvent | AskTextEvent | ArticleAskCiteEvent | AskDoneEvent | AskErrorEvent;
