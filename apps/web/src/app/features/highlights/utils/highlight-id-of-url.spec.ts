import { highlightIdOfUrl } from './highlight-id-of-url';

describe('highlightIdOfUrl', () => {
  it('reads the highlight of a library URL', () => {
    expect(highlightIdOfUrl('/links?preview=l1&highlight=h1')).toBe('h1');
    expect(highlightIdOfUrl('/links?highlight=h2#top')).toBe('h2');
  });

  it('is null without one, or with a blank one', () => {
    expect(highlightIdOfUrl('/links')).toBeNull();
    expect(highlightIdOfUrl('/links?preview=l1')).toBeNull();
    expect(highlightIdOfUrl('/links?highlight=%20')).toBeNull();
  });
});
