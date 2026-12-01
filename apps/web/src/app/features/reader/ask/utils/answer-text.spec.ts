import { answerAsText } from './answer-text';

const segments = [
  { text: 'Link rot means the page is gone ' },
  { cite: 2 },
  { text: '. Drift is quieter ' },
  { cite: 5 },
  { text: '.' },
];

describe('answerAsText', () => {
  it('keeps the citations as [¶N] for a copy or a note', () => {
    expect(answerAsText(segments, { citations: true })).toBe(
      'Link rot means the page is gone [¶2]. Drift is quieter [¶5].',
    );
  });

  it('drops them for a digest point and closes the space before punctuation', () => {
    expect(answerAsText(segments, { citations: false })).toBe(
      'Link rot means the page is gone. Drift is quieter.',
    );
  });

  it('keeps line breaks', () => {
    expect(answerAsText([{ text: 'One\n\nTwo  words' }], { citations: true })).toBe(
      'One\n\nTwo words',
    );
  });
});
