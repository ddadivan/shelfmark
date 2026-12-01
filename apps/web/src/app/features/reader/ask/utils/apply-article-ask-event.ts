import {
  ARTICLE_ASK_LIMIT,
  ASK_ERROR_REASON,
  ASK_EVENT_TYPE,
  type ArticleAskEvent,
} from '@shelfmark/contracts';
import type { StreamingSegment } from '@shelfmark/ui';
import { ARTICLE_ASK_CLIENT_REASON } from '../models/article-ask-client-reason.const';
import { ARTICLE_ASK_ENTRY_STATE } from '../models/article-ask-entry-state.const';
import type { ArticleAskEntry } from '../models/article-ask-entry.interface';

function appendText(segments: readonly StreamingSegment[], text: string): StreamingSegment[] {
  const last = segments.at(-1);
  return last && 'text' in last
    ? [...segments.slice(0, -1), { text: last.text + text }]
    : [...segments, { text }];
}

/** Characters of text in an answer so far (citations carry none). */
function textLength(segments: readonly StreamingSegment[]): number {
  return segments.reduce((sum, segment) => sum + ('text' in segment ? segment.text.length : 0), 0);
}

/**
 * An entry after one stream event (`meta` changes nothing here; the store reads its allowance):
 * text and citations add to the answer, `done` keeps the turn the server wrote, `error` ends it as
 * a limit (`quota`) or an error.
 */
export function applyArticleAskEvent(
  entry: ArticleAskEntry,
  event: ArticleAskEvent,
): ArticleAskEntry {
  switch (event.type) {
    case ASK_EVENT_TYPE.Text: {
      // The answer is capped like the API's own answers: more text is cut and the answer is cut short.
      const room = ARTICLE_ASK_LIMIT.AnswerMax - textLength(entry.segments);
      if (event.text.length <= room) {
        return { ...entry, segments: appendText(entry.segments, event.text) };
      }
      return {
        ...entry,
        segments: room > 0 ? appendText(entry.segments, event.text.slice(0, room)) : entry.segments,
        truncated: true,
      };
    }
    case ASK_EVENT_TYPE.Cite:
      return { ...entry, segments: [...entry.segments, { cite: event.block }] };
    case ASK_EVENT_TYPE.Done:
      return {
        ...entry,
        state: ARTICLE_ASK_ENTRY_STATE.Done,
        turn: { question: event.turn.question, answer: event.turn.answer },
        truncated: event.truncated,
      };
    case ASK_EVENT_TYPE.Error:
      return {
        ...entry,
        state:
          event.reason === ASK_ERROR_REASON.Quota
            ? ARTICLE_ASK_ENTRY_STATE.Limit
            : ARTICLE_ASK_ENTRY_STATE.Error,
        reason: event.reason,
        allowance: event.allowance,
        counted: event.counted,
      };
    default:
      return entry;
  }
}

/**
 * The stream stopped without a last event (Stop, the Notebook closed, a broken connection): what
 * arrived stays as a cut answer, which is not a turn of the chat; with nothing yet it is a failure
 * the person can try again (not counted by the web; the server decides what it counted).
 */
export function endArticleAskEntry(entry: ArticleAskEntry): ArticleAskEntry {
  if (entry.state !== ARTICLE_ASK_ENTRY_STATE.Streaming) {
    return entry;
  }
  return entry.segments.length > 0
    ? { ...entry, state: ARTICLE_ASK_ENTRY_STATE.Done, truncated: true }
    : {
        ...entry,
        state: ARTICLE_ASK_ENTRY_STATE.Error,
        reason: ASK_ERROR_REASON.Unavailable,
      };
}

/** The request was refused before the answer started (`reason`): not counted, "Try again" offered. */
export function refuseArticleAskEntry(
  entry: ArticleAskEntry,
  reason: typeof ARTICLE_ASK_CLIENT_REASON.RateLimited | typeof ARTICLE_ASK_CLIENT_REASON.NoCopy,
): ArticleAskEntry {
  return entry.state === ARTICLE_ASK_ENTRY_STATE.Streaming
    ? { ...entry, state: ARTICLE_ASK_ENTRY_STATE.Error, reason }
    : entry;
}

/** Stop keeps what arrived; nothing yet reads as stopped. */
export function stopArticleAskEntry(entry: ArticleAskEntry): ArticleAskEntry {
  return entry.state === ARTICLE_ASK_ENTRY_STATE.Streaming
    ? { ...entry, state: ARTICLE_ASK_ENTRY_STATE.Done, truncated: true }
    : entry;
}
