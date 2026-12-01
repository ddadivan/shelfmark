import type { McpHighlightRow } from './models/mcp-highlight-row.type';
import { toMcpHighlight } from './to-mcp-highlight';

const ROW: McpHighlightRow = {
  text: 'Passage',
  note: 'my note',
  createdAt: new Date('2026-11-01T10:00:00Z'),
  link: { id: 'l1', url: 'https://example.test/a', title: 'Title' },
};

describe('toMcpHighlight', () => {
  it('maps the allow-listed fields only, without the note', () => {
    const mapped = toMcpHighlight(ROW, false);
    expect(mapped).toEqual({
      linkId: 'l1',
      linkTitle: 'Title',
      linkUrl: 'https://example.test/a',
      text: 'Passage',
      createdAt: '2026-11-01T10:00:00.000Z',
    });
    expect(mapped).not.toHaveProperty('note');
  });

  it('adds the note (or null) for a notes token', () => {
    expect(toMcpHighlight(ROW, true).note).toBe('my note');
    expect(toMcpHighlight({ ...ROW, note: null }, true).note).toBeNull();
  });

  it('drops any extra column a row might carry', () => {
    const extra = {
      ...ROW,
      id: 'h1',
      userId: 'u1',
      startOffset: 3,
      prefix: 'p',
      fromName: 'Sam',
      link: { ...ROW.link, userId: 'u1' },
    };
    const keys = Object.keys(toMcpHighlight(extra, true)).sort();
    expect(keys).toEqual(['createdAt', 'linkId', 'linkTitle', 'linkUrl', 'note', 'text']);
  });
});
