import type { LinkDbClient } from './models/link-db-client.type';
import { loadHighlightSummaries, mapLinksWithHighlights } from './link-highlight-summaries';

function fakeDb(rows: unknown[]) {
  const queryRaw = vi.fn().mockResolvedValue(rows);
  return { db: { $queryRaw: queryRaw } as unknown as LinkDbClient, queryRaw };
}

describe('loadHighlightSummaries', () => {
  it('asks nothing for no links', async () => {
    const { db, queryRaw } = fakeDb([]);
    expect((await loadHighlightSummaries(db, 'u', [])).size).toBe(0);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('maps rows by link id with one query and collapses duplicate ids', async () => {
    const { db, queryRaw } = fakeDb([{ linkId: 'l1', count: 2, first: 'x' }]);
    const map = await loadHighlightSummaries(db, 'u', ['l1', 'l1', 'l2']);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(map.get('l1')).toEqual({ count: 2, first: 'x' });
    expect(map.has('l2')).toBe(false);
  });

  it('mapLinksWithHighlights gives null to links without highlights', async () => {
    const { db } = fakeDb([{ linkId: 'l1', count: 1, first: 'x' }]);
    const out = await mapLinksWithHighlights(db, 'u', [{ id: 'l1' }, { id: 'l2' }], (row, h) => ({
      id: row.id,
      h,
    }));
    expect(out).toEqual([
      { id: 'l1', h: { count: 1, first: 'x' } },
      { id: 'l2', h: null },
    ]);
  });
});
