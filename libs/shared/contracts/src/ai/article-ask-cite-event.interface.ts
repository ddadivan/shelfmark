import type { ASK_EVENT_TYPE } from './ask-event-type.const';

/** A citation in an article answer: `block` is a `¶N` number (1-based), validated against the block count. */
export interface ArticleAskCiteEvent {
  type: typeof ASK_EVENT_TYPE.Cite;
  block: number;
}
