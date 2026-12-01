import type { ArticleAskEntry } from '../models/article-ask-entry.interface';
import {
  applyArticleAskEvent,
  endArticleAskEntry,
  refuseArticleAskEntry,
  stopArticleAskEntry,
} from './apply-article-ask-event';

const entry: ArticleAskEntry = {
  id: 1,
  question: 'Why?',
  quote: null,
  state: 'streaming',
  segments: [],
  turn: null,
  truncated: false,
  reason: null,
  allowance: null,
  counted: false,
};
const allowance = { questionsLeft: 0, period: 'day', resetsOn: '2026-12-02' } as const;

describe('applyArticleAskEvent', () => {
  it('joins text and keeps citations in reading order', () => {
    let next = applyArticleAskEvent(entry, { type: 'text', text: 'Link rot ' });
    next = applyArticleAskEvent(next, { type: 'text', text: 'is real ' });
    next = applyArticleAskEvent(next, { type: 'cite', block: 2 });
    next = applyArticleAskEvent(next, { type: 'text', text: '.' });
    expect(next.segments).toEqual([{ text: 'Link rot is real ' }, { cite: 2 }, { text: '.' }]);
  });

  it('keeps the server turn on done', () => {
    const next = applyArticleAskEvent(entry, {
      type: 'done',
      sources: [],
      notFound: false,
      truncated: true,
      allowance,
      turn: { question: 'Why?', answer: 'Because [¶2]', links: [] },
      depth: 'quick',
      conversationId: null,
    });
    expect(next).toMatchObject({
      state: 'done',
      truncated: true,
      turn: { question: 'Why?', answer: 'Because [¶2]' },
    });
  });

  it('turns a quota error into the limit state and keeps counted', () => {
    expect(
      applyArticleAskEvent(entry, { type: 'error', reason: 'quota', counted: false, allowance }),
    ).toMatchObject({ state: 'limit', reason: 'quota', allowance });
    expect(
      applyArticleAskEvent(entry, {
        type: 'error',
        reason: 'unavailable',
        counted: true,
        allowance: null,
      }),
    ).toMatchObject({ state: 'error', counted: true });
  });

  it('ends a stream without a last event as a cut answer, or an error when empty', () => {
    expect(endArticleAskEntry({ ...entry, segments: [{ text: 'Hi' }] })).toMatchObject({
      state: 'done',
      truncated: true,
      turn: null,
    });
    expect(endArticleAskEntry(entry)).toMatchObject({ state: 'error', reason: 'unavailable' });
  });

  it('stops and refuses only a streaming entry', () => {
    expect(stopArticleAskEntry(entry)).toMatchObject({ state: 'done', truncated: true });
    expect(refuseArticleAskEntry(entry, 'no-copy')).toMatchObject({ reason: 'no-copy' });
    const done = { ...entry, state: 'done' } as const;
    expect(stopArticleAskEntry(done)).toBe(done);
    expect(refuseArticleAskEntry(done, 'rate-limited')).toBe(done);
  });
});
