import { articleAskAllowanceLine } from './article-ask-allowance-line';

describe('articleAskAllowanceLine', () => {
  it('says "4 of 5" from the API count and the tier total', () => {
    const line = articleAskAllowanceLine(
      { questionsLeft: 4, period: 'month', resetsOn: '2026-12-01' },
      'free',
    );
    expect(line.key.startsWith('articleAsk.allowance.month.')).toBe(true);
    expect(line.params).toEqual({ left: 4, total: 5 });
  });

  it('uses the day limit of the AI pack', () => {
    const line = articleAskAllowanceLine(
      { questionsLeft: 12, period: 'day', resetsOn: '2026-12-02' },
      'ai-pack',
    );
    expect(line.key.startsWith('articleAsk.allowance.day.')).toBe(true);
    expect(line.params).toEqual({ left: 12, total: 50 });
  });

  it('falls back to the plain line without a tier', () => {
    const line = articleAskAllowanceLine(
      { questionsLeft: 3, period: 'month', resetsOn: '2026-12-01' },
      null,
    );
    expect(line.key.startsWith('ai.ask.left.month.')).toBe(true);
    expect(line.params).toEqual({ count: 3 });
  });
});
