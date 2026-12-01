import { highlightOpenParams } from './highlight-open-params';

describe('highlightOpenParams', () => {
  it('names the link preview and the highlight', () => {
    expect(highlightOpenParams('l1', 'h1')).toEqual({ preview: 'l1', highlight: 'h1' });
  });
});
