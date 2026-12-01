import { ARTICLE_ASK_LIMIT } from '@shelfmark/contracts';
import { ArticleCitationStream } from './article-citation-stream';

type Event = { type: 'text'; text: string } | { type: 'cite'; block: number };

function run(stream: ArticleCitationStream, ...deltas: string[]): Event[] {
  return [...deltas.flatMap((delta) => stream.push(delta)), ...stream.flush()] as Event[];
}

describe('ArticleCitationStream', () => {
  it('turns [¶N] within the block count into cite events and keeps the marker in the answer', () => {
    const stream = new ArticleCitationStream(5);
    expect(run(stream, 'It rests overnight [¶2]. And more [¶5].')).toEqual([
      { type: 'text', text: 'It rests overnight ' },
      { type: 'cite', block: 2 },
      { type: 'text', text: '. And more ' },
      { type: 'cite', block: 5 },
      { type: 'text', text: '.' },
    ]);
    expect(stream.answer).toBe('It rests overnight [¶2]. And more [¶5].');
    expect(stream.cited).toEqual([2, 5]);
    expect(stream.hasText).toBe(true);
  });

  it('drops a marker outside 1..blockCount (never cited, never shown)', () => {
    const stream = new ArticleCitationStream(3);
    const events = run(stream, 'a [¶0]b [¶4]c [¶99999]d [¶3]');
    expect(events.filter((event) => event.type === 'cite')).toEqual([{ type: 'cite', block: 3 }]);
    expect(stream.answer).toBe('a b c d [¶3]');
    expect(JSON.stringify(events)).not.toContain('¶4');
  });

  it('holds back a marker split across deltas, and lets other brackets pass as text', () => {
    const stream = new ArticleCitationStream(9);
    const events = run(stream, 'see [', '¶', '1', '] and [2024] and [¶x] and [¶');
    expect(events.filter((event) => event.type === 'cite')).toEqual([{ type: 'cite', block: 1 }]);
    expect(stream.answer).toBe('see [¶1] and [2024] and [¶x] and [¶');
  });

  it('cuts at the answer cap, markers included, and never on half a surrogate pair', () => {
    const stream = new ArticleCitationStream(3, 10);
    const events = run(stream, 'abcdefgh[¶1]ijkl');
    expect(stream.truncated).toBe(true);
    expect(stream.answer.length).toBeLessThanOrEqual(10);
    expect(events.at(-1)).toEqual({ type: 'text', text: 'abcdefgh' });
    expect(stream.push('more')).toEqual([]);
    expect(stream.flush()).toEqual([]);

    const emoji = new ArticleCitationStream(3, 3);
    run(emoji, 'ab😀c');
    expect(emoji.answer).toBe('ab');
    expect(emoji.truncated).toBe(true);
  });

  it('keeps a finished answer within the history answer limit', () => {
    const stream = new ArticleCitationStream(3);
    run(stream, 'x'.repeat(ARTICLE_ASK_LIMIT.AnswerMax + 100));
    expect(stream.answer.length).toBe(ARTICLE_ASK_LIMIT.AnswerMax);
    expect(stream.truncated).toBe(true);
  });

  it('reports no text for an answer of citations only', () => {
    const stream = new ArticleCitationStream(3);
    run(stream, '[¶1]');
    expect(stream.hasText).toBe(false);
  });
});
