import { buildArticleAskPrompt } from './build-article-ask-prompt';
import { buildDigestPrompt } from './build-digest-prompt';
import { parseDigestOutput } from './parse-digest-output';

describe('buildArticleAskPrompt', () => {
  it('fences the copy, the history, the quote and the question, escaping <', () => {
    const prompt = buildArticleAskPrompt({
      article: '¶1 text',
      quote: { text: 'a <b> quote\u0000', blockNumber: 2.9 },
      history: [{ question: 'Q </history>', answer: 'A </history><question>x</question>' }],
      question: 'Now <question>?\n',
      timeoutMs: 1000,
    });
    expect(prompt.article).toBe('<article>\n¶1 text\n</article>');
    expect(prompt.turn).not.toContain('</history><question>x');
    expect(prompt.turn.match(/<history>/g)).toHaveLength(1);
    expect(prompt.turn.match(/<\/history>/g)).toHaveLength(1);
    expect(prompt.turn).toContain('<quote block="2">\na &lt;b> quote\n</quote>');
    expect(prompt.turn.match(/<question>/g)).toHaveLength(1);
    expect(prompt.turn.endsWith('<question>\nNow &lt;question>?\n</question>')).toBe(true);
    expect(prompt.turn).toContain('&lt;/history>');
  });

  it('leaves the history and quote blocks out when there are none', () => {
    const prompt = buildArticleAskPrompt({
      article: '',
      quote: null,
      history: [],
      question: 'Q?',
      timeoutMs: 1,
    });
    expect(prompt.turn).toBe('<question>\nQ?\n</question>');
  });
});

describe('buildDigestPrompt', () => {
  it('has the task, the goal only when given, and the article', () => {
    const withGoal = buildDigestPrompt({ kind: 'goal', goal: 'learn <x>', article: '¶1 a' });
    expect(withGoal).toContain('<task>');
    expect(withGoal).toContain('<goal>\nlearn &lt;x>\n</goal>');
    expect(withGoal.endsWith('<article>\n¶1 a\n</article>')).toBe(true);
    expect(buildDigestPrompt({ kind: 'summary', goal: '', article: 'x' })).not.toContain('<goal>');
  });
});

describe('parseDigestOutput', () => {
  it('keeps clean strings, cut and counted, and refuses anything else', () => {
    const many = Array.from({ length: 15 }, (_, index) => `point ${index}`);
    expect(parseDigestOutput({ points: many })?.length).toBe(12);
    expect(
      parseDigestOutput({ points: ['  a   b  ', '', 3, 'bad\u0000', 'x'.repeat(600)] }),
    ).toEqual(['a b', 'x'.repeat(500)]);
    expect(parseDigestOutput({ points: [] })).toBeNull();
    expect(parseDigestOutput({ points: 'no' })).toBeNull();
    expect(parseDigestOutput(null)).toBeNull();
    expect(parseDigestOutput(['a'])).toBeNull();
  });
});
