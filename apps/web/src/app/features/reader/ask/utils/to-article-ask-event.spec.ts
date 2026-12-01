import { createSseParser } from '../../../ai/utils/parse-sse';
import { toArticleAskEvent } from './to-article-ask-event';

const allowance = { questionsLeft: 4, period: 'month', resetsOn: '2026-12-01' };

describe('toArticleAskEvent', () => {
  it('reads cite with a block number', () => {
    expect(toArticleAskEvent({ type: 'cite', block: 2 })).toEqual({ type: 'cite', block: 2 });
  });

  it('skips a cite without a positive whole block, and the shelf-only events', () => {
    expect(toArticleAskEvent({ type: 'cite', block: 0 })).toBeNull();
    expect(toArticleAskEvent({ type: 'cite', block: 1.5 })).toBeNull();
    expect(toArticleAskEvent({ type: 'cite', n: 2 })).toBeNull();
    expect(
      toArticleAskEvent({ type: 'activity', activity: 'search', phase: 'start', found: null }),
    ).toBeNull();
    expect(toArticleAskEvent({ type: 'links', items: [], total: null, search: null })).toBeNull();
  });

  it('reads meta, text and error like Ask your shelf', () => {
    expect(toArticleAskEvent({ type: 'meta', allowance })).toEqual({ type: 'meta', allowance });
    expect(toArticleAskEvent({ type: 'text', text: 'Hi' })).toEqual({ type: 'text', text: 'Hi' });
    expect(
      toArticleAskEvent({ type: 'error', reason: 'quota', counted: false, allowance: null }),
    ).toEqual({ type: 'error', reason: 'quota', counted: false, allowance: null });
  });

  it('parses a split stream in order', () => {
    const parser = createSseParser(toArticleAskEvent);
    const first = parser.push('data: {"type":"text","text":"Rot "}\n\ndata: {"type":"ci');
    const second = parser.push('te","block":2}\n\ndata: {"type":"bogus"}\n\n');
    expect([...first, ...second, ...parser.end()]).toEqual([
      { type: 'text', text: 'Rot ' },
      { type: 'cite', block: 2 },
    ]);
  });
});
