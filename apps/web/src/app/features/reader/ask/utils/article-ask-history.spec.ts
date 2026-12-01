import { ARTICLE_ASK_LIMIT } from '@shelfmark/contracts';
import { articleAskHistory } from './article-ask-history';

const turn = (n: number, size = 10) => ({ question: `q${n}`, answer: 'a'.repeat(size) });

describe('articleAskHistory', () => {
  it('keeps every turn that fits, oldest first', () => {
    expect(articleAskHistory([turn(1), turn(2)])).toEqual([turn(1), turn(2)]);
  });

  it('keeps the newest HistoryMax turns', () => {
    const turns = Array.from({ length: 13 }, (_, i) => turn(i + 1));
    const kept = articleAskHistory(turns);
    expect(kept).toHaveLength(ARTICLE_ASK_LIMIT.HistoryMax);
    expect(kept[0]?.question).toBe('q4');
    expect(kept.at(-1)?.question).toBe('q13');
  });

  it('drops older turns whole once the characters pass HistoryCharsMax', () => {
    const big = ARTICLE_ASK_LIMIT.AnswerMax;
    const kept = articleAskHistory([
      turn(1, big),
      turn(2, big),
      turn(3, big),
      turn(4, big),
      turn(5, big),
      turn(6, big),
    ]);
    const chars = kept.reduce((sum, t) => sum + t.question.length + t.answer.length, 0);
    expect(chars).toBeLessThanOrEqual(ARTICLE_ASK_LIMIT.HistoryCharsMax);
    expect(kept.at(-1)?.question).toBe('q6');
    expect(kept.length).toBeLessThan(6);
  });

  it('cuts an answer to AnswerMax', () => {
    const kept = articleAskHistory([turn(1, ARTICLE_ASK_LIMIT.AnswerMax + 500)]);
    expect(kept[0]?.answer).toHaveLength(ARTICLE_ASK_LIMIT.AnswerMax);
  });
});
