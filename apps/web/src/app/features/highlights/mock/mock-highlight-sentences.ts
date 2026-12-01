import type { MockHighlightSentence } from './models/mock-highlight-sentence.interface';

/** Whole sentences of `text` (a capital to the full stop) between `min` and `max` characters. */
export function mockHighlightSentences(
  text: string,
  min: number,
  max: number,
): MockHighlightSentence[] {
  const found: MockHighlightSentence[] = [];
  for (const match of text.matchAll(/[A-Z][^.!?\n]*[.!?]/g)) {
    const length = match[0].length;
    if (length >= min && length <= max) {
      found.push({ start: match.index, end: match.index + length });
    }
  }
  return found;
}

/**
 * `count` different sentences spread over the list, starting at a place that depends on `seed`
 * (so two links of the same sample article do not highlight the same passages).
 */
export function pickMockSentences(
  sentences: readonly MockHighlightSentence[],
  count: number,
  seed: number,
): MockHighlightSentence[] {
  if (sentences.length === 0) {
    return [];
  }
  const wanted = Math.min(count, sentences.length);
  const step = Math.max(1, Math.floor(sentences.length / wanted));
  const picked = new Map<number, MockHighlightSentence>();
  for (let i = 0; picked.size < wanted && i < sentences.length * 2; i++) {
    const index = (seed * 5 + i * step) % sentences.length;
    const sentence = sentences[index];
    if (sentence && !picked.has(index)) {
      picked.set(index, sentence);
    }
  }
  return [...picked.values()].sort((a, b) => a.start - b.start);
}
