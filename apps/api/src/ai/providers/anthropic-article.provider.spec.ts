import type { ArticleAskChunk } from '../models/article-ask-chunk.type';
import type { ArticleAskInput } from '../models/article-ask-input.interface';
import { AnthropicAiProvider, articleAskParamsFor, digestParamsFor } from './anthropic-ai.provider';
import type { AnthropicClient } from './anthropic-ai.provider';

const input: ArticleAskInput = {
  article: '¶1 Bread rests.',
  quote: null,
  history: [{ question: 'Earlier?', answer: 'It does [¶1].' }],
  question: 'How long?',
  timeoutMs: 9000,
};

function fakeStream(events: unknown[], final: unknown, failAfter?: unknown) {
  const abort = vi.fn();
  return {
    abort,
    finalMessage: vi.fn(() => Promise.resolve(final)),
    async *[Symbol.asyncIterator]() {
      for (const event of events) yield event;
      if (failAfter !== undefined) throw failAfter;
    },
  };
}

async function collect(stream: AsyncIterable<ArticleAskChunk>): Promise<ArticleAskChunk[]> {
  const chunks: ArticleAskChunk[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
}

const usage = {
  input_tokens: 5,
  output_tokens: 7,
  cache_read_input_tokens: 3,
  cache_creation_input_tokens: 2,
};

describe('articleAskParamsFor (ADR 0063)', () => {
  it('sends Haiku 5.5 without tools or thinking, the copy as the cached first block, history as data', () => {
    const params = articleAskParamsFor(input);
    expect(params.model).toBe('claude-haiku-5-5');
    expect(params.thinking).toEqual({ type: 'disabled' });
    expect(params).not.toHaveProperty('tools');
    expect(params.system).toEqual([
      expect.objectContaining({ type: 'text', cache_control: { type: 'ephemeral' } }),
    ]);
    expect(params.messages).toHaveLength(1);
    const [only] = params.messages;
    expect(only?.role).toBe('user');
    const content = only?.content as { type: string; text: string; cache_control?: unknown }[];
    expect(content).toHaveLength(2);
    expect(content[0]).toMatchObject({
      text: '<article>\n¶1 Bread rests.\n</article>',
      cache_control: { type: 'ephemeral' },
    });
    expect(content[1]?.cache_control).toBeUndefined();
    expect(content[1]?.text).toContain('<history>');
    expect(params.messages.some((message) => message.role === 'assistant')).toBe(false);
  });
});

describe('digestParamsFor', () => {
  it('asks for the points as structured output', () => {
    const params = digestParamsFor({ kind: 'summary', goal: '', article: '¶1 x' });
    expect(params.model).toBe('claude-haiku-5-5');
    expect(params.output_config?.format).toMatchObject({ type: 'json_schema' });
    expect(params.messages[0]?.content).toContain('<article>');
  });
});

describe('AnthropicAiProvider article calls', () => {
  it('streams text, then an end with the stop reason and usage', async () => {
    const stream = fakeStream(
      [
        { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Overnight ' } },
        { type: 'content_block_delta', delta: { type: 'text_delta', text: '' } },
        { type: 'content_block_start', content_block: { type: 'text' } },
        { type: 'content_block_delta', delta: { type: 'text_delta', text: '[¶1].' } },
      ],
      { stop_reason: 'end_turn', content: [], usage },
    );
    const streamFn = vi.fn(() => stream);
    const provider = new AnthropicAiProvider({
      messages: { stream: streamFn },
    } as unknown as AnthropicClient);
    const controller = new AbortController();
    expect(await collect(provider.askArticle(input, controller.signal))).toEqual([
      { type: 'text', text: 'Overnight ' },
      { type: 'text', text: '[¶1].' },
      {
        type: 'end',
        stopReason: 'done',
        usage: { input: 5, cacheRead: 3, cacheWrite: 2, output: 7 },
      },
    ]);
    expect(streamFn).toHaveBeenCalledWith(expect.anything(), {
      timeout: 9000,
      maxRetries: 0,
      signal: controller.signal,
    });
  });

  it('ends with one error on a failure, retryable for a 5xx, and aborts an abandoned stream', async () => {
    const stream = fakeStream([], null, Object.assign(new Error('boom'), { status: 529 }));
    const provider = new AnthropicAiProvider({
      messages: { stream: vi.fn(() => stream) },
    } as unknown as AnthropicClient);
    expect(await collect(provider.askArticle(input, new AbortController().signal))).toEqual([
      { type: 'error', retryable: true },
    ]);
    const rejected = fakeStream([], null, Object.assign(new Error('bad'), { status: 400 }));
    const second = new AnthropicAiProvider({
      messages: { stream: vi.fn(() => rejected) },
    } as unknown as AnthropicClient);
    expect(await collect(second.askArticle(input, new AbortController().signal))).toEqual([
      { type: 'error', retryable: false },
    ]);

    const open = fakeStream(
      [{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'x' } }],
      { stop_reason: 'end_turn', content: [], usage },
    );
    const third = new AnthropicAiProvider({
      messages: { stream: vi.fn(() => open) },
    } as unknown as AnthropicClient);
    for await (const chunk of third.askArticle(input, new AbortController().signal)) {
      if (chunk.type === 'text') break;
    }
    expect(open.abort).toHaveBeenCalled();
  });

  it('drafts a digest through messages.create and maps refusal and failure', async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce({
        stop_reason: 'end_turn',
        content: [{ type: 'text', text: '{"points":["a"]}' }],
      })
      .mockResolvedValueOnce({ stop_reason: 'refusal', content: [] })
      .mockRejectedValueOnce(Object.assign(new Error('x'), { status: 429 }));
    const provider = new AnthropicAiProvider({
      messages: { create },
    } as unknown as AnthropicClient);
    const request = { kind: 'summary', goal: '', article: '¶1 a' } as const;
    expect(await provider.draftDigest(request)).toEqual({
      type: 'output',
      output: { points: ['a'] },
    });
    expect(await provider.draftDigest(request)).toEqual({ type: 'refusal' });
    expect(await provider.draftDigest(request)).toEqual({ type: 'error', retryable: true });
  });
});
