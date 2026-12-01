import { DIGEST_KIND } from '@shelfmark/contracts';
import { toDigestKind, toPoints } from './to-export-digest';

describe('export digest mapping', () => {
  it('keeps a known kind and reads an unknown one as key points', () => {
    expect(toDigestKind(DIGEST_KIND.Terms)).toBe(DIGEST_KIND.Terms);
    expect(toDigestKind('made-up')).toBe(DIGEST_KIND.KeyPoints);
  });

  it('keeps only strings of a points array', () => {
    expect(toPoints(['a', 'b'])).toEqual(['a', 'b']);
    expect(toPoints(['a', 1, null])).toEqual(['a']);
    expect(toPoints({ a: 1 })).toEqual([]);
  });
});
