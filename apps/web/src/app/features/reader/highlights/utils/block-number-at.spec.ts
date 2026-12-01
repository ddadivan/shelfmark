import { fixtureText } from '../../../../../testing/highlights-fixture';
import { blockNumberAt } from './block-number-at';

describe('blockNumberAt', () => {
  const { text, segments } = fixtureText();

  it('is the block of the segment that holds the offset, one based', () => {
    expect(blockNumberAt(segments, 0)).toBe(1);
    expect(blockNumberAt(segments, text.indexOf('link rot'))).toBe(2);
    expect(blockNumberAt(segments, text.indexOf('A saved'))).toBe(3);
  });

  it('is null without segments', () => {
    expect(blockNumberAt([], 4)).toBeNull();
  });
});
