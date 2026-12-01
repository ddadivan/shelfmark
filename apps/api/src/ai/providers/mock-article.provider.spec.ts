import type { ArticleAskChunk } from '../models/article-ask-chunk.type';
import type { ArticleAskInput } from '../models/article-ask-input.interface';
import { MockAiProvider } from './mock-ai.provider';

const NO_WAIT = () => Promise.resolve();
const input = (question: string, extra: Partial<ArticleAskInput> = {}): ArticleAskInput => ({
  article: '¶1 First.',
  quote: null,
  history: [],
  question,
  timeoutMs: 1000,
  ...extra,
});

async function collect(stream: AsyncIterable<ArticleAskChunk>): Promise<ArticleAskChunk[]> {
  const chunks: ArticleAskChunk[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
}

describe('MockAiProvider article calls', () => {
  const provider = new MockAiProvider(NO_WAIT, 0);

  it('answers word by word, citing the quote block (else the first), then ends', async () => {
    const chunks = await collect(
      provider.askArticle(
        input('How?', { quote: { text: 'x', blockNumber: 4 } }),
        new AbortController().signal,
      ),
    );
    const text = chunks.map((chunk) => (chunk.type === 'text' ? chunk.text : '')).join('');
    expect(text).toContain('[¶4]');
    expect(chunks.at(-1)).toMatchObject({ type: 'end', stopReason: 'done' });
    const plain = await collect(provider.askArticle(input('How?'), new AbortController().signal));
    expect(plain.map((chunk) => (chunk.type === 'text' ? chunk.text : '')).join('')).toContain(
      '[¶1]',
    );
  });

  it('fails, refuses, cuts and cites a block that does not exist on its triggers', async () => {
    const signal = new AbortController().signal;
    expect(await collect(provider.askArticle(input('ai-fail'), signal))).toEqual([
      { type: 'error', retryable: true },
    ]);
    expect(await collect(provider.askArticle(input('ai-refuse'), signal))).toEqual([
      {
        type: 'end',
        stopReason: 'refusal',
        usage: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
      },
    ]);
    const cut = await collect(provider.askArticle(input('ai-cut'), signal));
    expect(cut.filter((chunk) => chunk.type === 'text')).toHaveLength(2);
    expect(cut.at(-1)).toEqual({ type: 'error', retryable: true });
    const bad = await collect(provider.askArticle(input('ai-bad-cite'), signal));
    expect(JSON.stringify(bad)).toContain('9999');
  });

  it('ends with an error when aborted, before or during the answer', async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await collect(provider.askArticle(input('How?'), controller.signal))).toEqual([
      { type: 'error', retryable: true },
    ]);
    const late = new AbortController();
    const aborting = new MockAiProvider(() => {
      late.abort();
      return Promise.resolve();
    }, 0);
    expect((await collect(aborting.askArticle(input('How?'), late.signal))).at(-1)).toEqual({
      type: 'error',
      retryable: true,
    });
  });

  it('drafts digest points from the first lines of the article, and honours the markers', async () => {
    const article = '<article>\n¶1 One.\n¶2 Two.\n¶3 Three.\n¶4 Four.\n</article>';
    expect(await provider.draftDigest({ kind: 'key-points', goal: '', article })).toEqual({
      type: 'output',
      output: { points: ['One.', 'Two.', 'Three.'] },
    });
    expect(await provider.draftDigest({ kind: 'goal', goal: 'ai-refuse', article })).toEqual({
      type: 'refusal',
    });
    expect(await provider.draftDigest({ kind: 'goal', goal: 'ai-fail', article })).toEqual({
      type: 'error',
      retryable: true,
    });
  });
});
