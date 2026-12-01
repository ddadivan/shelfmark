import { sharedHighlightsFavicon } from './shared-highlights-favicon';

const TOKEN = 'sampleToken-sampleToke';

describe('sharedHighlightsFavicon', () => {
  it('keeps the API’s own public favicon path', () => {
    const path = `/api/public/highlights/${TOKEN}/favicon`;
    expect(sharedHighlightsFavicon(path)).toBe(path);
  });

  it.each([
    null,
    '',
    'https://evil.example/favicon.ico',
    '//evil.example/api/public/highlights/x/favicon',
    `/api/public/highlights/${TOKEN}/favicon?x=1`,
    '/api/public/highlights/short/favicon',
    'javascript:alert(1)',
  ])('drops %s', (path) => {
    expect(sharedHighlightsFavicon(path)).toBeUndefined();
  });
});
