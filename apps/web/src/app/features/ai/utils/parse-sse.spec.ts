import { ASK_EVENT_TYPE, type AskEvent } from '@shelfmark/contracts';
import { createAskSseParser, createSseParser, SSE_BLOCK_MAX } from './parse-sse';

const ALLOWANCE = { questionsLeft: 3, period: 'day', resetsOn: '2026-11-19' } as const;
const LINK = { id: 'l1', url: 'https://a.example/', title: 'A', tags: [] };

function frame(event: unknown): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

describe('createAskSseParser', () => {
  it('reads several events in one chunk, in order', () => {
    const parser = createAskSseParser();
    const events = parser.push(
      frame({ type: 'meta', allowance: ALLOWANCE }) +
        frame({ type: 'text', text: 'Hi\nthere ' }) +
        frame({ type: 'cite', n: 1 }),
    );
    expect(events).toEqual<AskEvent[]>([
      { type: ASK_EVENT_TYPE.Meta, allowance: ALLOWANCE },
      { type: ASK_EVENT_TYPE.Text, text: 'Hi\nthere ' },
      { type: ASK_EVENT_TYPE.Cite, n: 1 },
    ]);
  });

  it('joins an event split over chunks, anywhere, also CRLF', () => {
    const parser = createAskSseParser();
    const whole = frame({ type: 'text', text: 'split' }).replace('\n\n', '\r\n\r\n');
    const pieces = [whole.slice(0, 3), whole.slice(3, 15), whole.slice(15, -1), whole.slice(-1)];
    const events = pieces.flatMap((piece) => parser.push(piece));
    expect(events).toEqual([{ type: 'text', text: 'split' }]);
  });

  it('skips broken JSON, unknown types, missing fields and lines without data', () => {
    const parser = createAskSseParser();
    const events = parser.push(
      'data: {broken\n\n' +
        ': comment\n\n' +
        'event: ping\n\n' +
        frame({ type: 'ping' }) +
        frame({ type: 'text' }) +
        frame({ type: 'cite', n: 0 }) +
        frame({ type: 'cite', n: 1.5 }) +
        frame(['text']) +
        frame({ type: 'meta', allowance: { questionsLeft: -1 } }) +
        frame({ type: 'error', reason: 'nope', counted: false, allowance: null }) +
        frame({
          type: 'done',
          sources: [{ n: 1, link: { id: 1 } }],
          notFound: false,
          truncated: false,
          allowance: ALLOWANCE,
          turn: { question: '', answer: '', links: [] },
          depth: 'quick',
          conversationId: null,
        }) +
        frame({
          type: 'done',
          sources: [{ n: 1 }],
          notFound: false,
          truncated: false,
          allowance: ALLOWANCE,
          turn: { question: '', answer: '', links: [] },
          depth: 'quick',
          conversationId: null,
        }) +
        frame({
          type: 'done',
          sources: 'x',
          notFound: false,
          truncated: false,
          allowance: ALLOWANCE,
          turn: { question: '', answer: '', links: [] },
          depth: 'quick',
          conversationId: null,
        }) +
        frame({ type: 'text', text: 'kept' }),
    );
    expect(events).toEqual([{ type: 'text', text: 'kept' }]);
  });

  it('reads done and error events with their fields', () => {
    const parser = createAskSseParser();
    const events = parser.push(
      frame({
        type: 'done',
        sources: [{ n: 1, link: LINK }],
        notFound: false,
        truncated: true,
        allowance: ALLOWANCE,
        turn: { question: '', answer: '', links: [] },
        depth: 'quick',
        conversationId: null,
        extra: 1,
      }) +
        frame({ type: 'error', reason: 'quota', counted: false, allowance: ALLOWANCE }) +
        frame({ type: 'error', reason: 'off', counted: false, allowance: null }),
    );
    expect(events).toEqual([
      {
        type: 'done',
        sources: [{ n: 1, link: LINK }],
        notFound: false,
        truncated: true,
        allowance: ALLOWANCE,
        turn: { question: '', answer: '', links: [] },
        depth: 'quick',
        conversationId: null,
      },
      { type: 'error', reason: 'quota', counted: false, allowance: ALLOWANCE },
      { type: 'error', reason: 'off', counted: false, allowance: null },
    ]);
  });

  it('keeps a partial event until the end, then reads it', () => {
    const parser = createAskSseParser();
    expect(parser.push('data: {"type":"text","text":"tail"}')).toEqual([]);
    expect(parser.end()).toEqual([{ type: 'text', text: 'tail' }]);
    expect(parser.end()).toEqual([]);
  });
});

describe('createSseParser limits', () => {
  const narrow = (value: unknown): { n: number } | null =>
    typeof value === 'object' && value !== null && 'n' in value && typeof value.n === 'number'
      ? { n: value.n }
      : null;

  it('drops an event larger than the limit and carries on with the next one', () => {
    const parser = createSseParser(narrow);
    const big = `data: {"n":1,"pad":"${'x'.repeat(SSE_BLOCK_MAX)}"}\n\n`;
    expect(parser.push(`${big}data: {"n":2}\n\n`)).toEqual([{ n: 2 }]);
  });

  it('never buffers an event that does not end: it skips to the next blank line', () => {
    const parser = createSseParser(narrow);
    expect(parser.push('data: {"n":1,"pad":"')).toEqual([]);
    expect(parser.push('x'.repeat(SSE_BLOCK_MAX))).toEqual([]);
    // More of the same event: still skipped, nothing is kept.
    expect(parser.push('y'.repeat(SSE_BLOCK_MAX))).toEqual([]);
    expect(parser.push('"}\n\ndata: {"n":3}\n\n')).toEqual([{ n: 3 }]);
    expect(parser.end()).toEqual([]);
  });

  it('keeps an event just under the limit', () => {
    const parser = createSseParser(narrow);
    const pad = 'x'.repeat(SSE_BLOCK_MAX - 40);
    expect(parser.push(`data: {"n":4,"pad":"${pad}"}\n\n`)).toEqual([{ n: 4 }]);
  });
});
