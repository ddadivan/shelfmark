import { mockHighlightSentences, pickMockSentences } from './mock-highlight-sentences';

const TEXT =
  'Short one. A sentence that is long enough to be a highlight of its own. Another sentence that is also long enough for a highlight. And a third sentence which is long enough as well, really.';

describe('mock highlight sentences', () => {
  it('finds whole sentences of a fitting length', () => {
    const sentences = mockHighlightSentences(TEXT, 36, 200);
    expect(sentences.map((item) => TEXT.slice(item.start, item.end))).toEqual([
      'A sentence that is long enough to be a highlight of its own.',
      'Another sentence that is also long enough for a highlight.',
      'And a third sentence which is long enough as well, really.',
    ]);
  });

  it('picks different sentences in reading order, never more than there are', () => {
    const sentences = mockHighlightSentences(TEXT, 36, 200);
    const two = pickMockSentences(sentences, 2, 0);
    expect(two).toHaveLength(2);
    const [first, second] = two.map((item) => item.start);
    expect(first).toBeLessThan(second ?? -1);
    expect(pickMockSentences(sentences, 9, 1)).toHaveLength(3);
    expect(pickMockSentences([], 3, 0)).toEqual([]);
  });

  it('starts elsewhere for another seed', () => {
    const sentences = mockHighlightSentences(TEXT, 36, 200);
    const a = pickMockSentences(sentences, 1, 0);
    const b = pickMockSentences(sentences, 1, 1);
    expect(a[0]).not.toEqual(b[0]);
  });
});
