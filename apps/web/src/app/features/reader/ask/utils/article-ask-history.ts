import { ARTICLE_ASK_LIMIT, type ArticleAskTurn } from '@shelfmark/contracts';
import type { ArticleAskEntry } from '../models/article-ask-entry.interface';

/** The finished turns of the chat, oldest first (a stopped, cut-off or failed one has none). */
export function articleAskTurns(entries: readonly ArticleAskEntry[]): ArticleAskTurn[] {
  return entries.flatMap((entry) => (entry.turn === null ? [] : [entry.turn]));
}

/**
 * What the next question sends back (`ArticleAskRequest.history`): the newest turns that fit
 * `HistoryMax` turns and `HistoryCharsMax` characters together, oldest first, each answer cut to
 * `AnswerMax`. Older turns are dropped whole, never half, so the server's limits always hold.
 */
export function articleAskHistory(turns: readonly ArticleAskTurn[]): ArticleAskTurn[] {
  const kept: ArticleAskTurn[] = [];
  let chars = 0;
  for (const turn of [...turns].reverse()) {
    const answer = turn.answer.slice(0, ARTICLE_ASK_LIMIT.AnswerMax);
    const size = turn.question.length + answer.length;
    if (
      kept.length >= ARTICLE_ASK_LIMIT.HistoryMax ||
      chars + size > ARTICLE_ASK_LIMIT.HistoryCharsMax
    ) {
      break;
    }
    kept.unshift({ question: turn.question, answer });
    chars += size;
  }
  return kept;
}
