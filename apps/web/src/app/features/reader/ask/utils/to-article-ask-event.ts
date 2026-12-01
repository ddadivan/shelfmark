import { ASK_EVENT_TYPE, type ArticleAskEvent } from '@shelfmark/contracts';
import { toAskEvent } from '../../../ai/utils/to-ask-event';

/**
 * Narrows one parsed `data:` payload of the article Ask stream to an `ArticleAskEvent`, or `null`
 * for anything else (an unknown type, a missing field, or an event only Ask your shelf sends:
 * `activity`, `links`), which the reader then skips. `meta`, `text`, `done` and `error` have the
 * shapes of Ask your shelf; `cite` carries the block number (`¶N`, a positive whole number).
 */
export function toArticleAskEvent(value: unknown): ArticleAskEvent | null {
  if (typeof value === 'object' && value !== null && 'type' in value) {
    if (value.type === ASK_EVENT_TYPE.Cite) {
      const block = 'block' in value ? value.block : undefined;
      return typeof block === 'number' && Number.isInteger(block) && block > 0
        ? { type: ASK_EVENT_TYPE.Cite, block }
        : null;
    }
  }
  const event = toAskEvent(value);
  if (event === null) {
    return null;
  }
  switch (event.type) {
    case ASK_EVENT_TYPE.Meta:
    case ASK_EVENT_TYPE.Text:
    case ASK_EVENT_TYPE.Done:
    case ASK_EVENT_TYPE.Error:
      return event;
    default:
      return null;
  }
}
