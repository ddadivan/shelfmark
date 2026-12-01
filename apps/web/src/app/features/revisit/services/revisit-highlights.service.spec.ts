import { TestBed } from '@angular/core/testing';
import { HIGHLIGHT_LIMIT, type HighlightListItem } from '@shelfmark/contracts';
import { of, throwError } from 'rxjs';
import { HIGHLIGHTS_LIBRARY_API } from '../../highlights/models/highlights-library-api.const';
import type { HighlightsLibraryApi } from '../../highlights/models/highlights-library-api.interface';
import { RevisitHighlights } from './revisit-highlights.service';

const item = (id: string) => ({ id }) as unknown as HighlightListItem;

function setup(revisit: HighlightsLibraryApi['revisit']) {
  const api = { revisit: vi.fn(revisit) } as unknown as HighlightsLibraryApi;
  TestBed.configureTestingModule({
    providers: [{ provide: HIGHLIGHTS_LIBRARY_API, useValue: api }, RevisitHighlights],
  });
  return { service: TestBed.inject(RevisitHighlights), api };
}

describe('RevisitHighlights', () => {
  it('draws the first three without exclude', async () => {
    const { service, api } = setup(() => of({ items: [item('a'), item('b'), item('c')] }));
    await service.load();
    expect(api.revisit).toHaveBeenCalledWith([]);
    expect(service.items().map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(service.loaded()).toBe(true);
    expect(service.shown()).toBe(true);
  });

  it('asks for others with the ids shown so far', async () => {
    const answers = [[item('a'), item('b')], [item('c')]];
    const { service, api } = setup(() => of({ items: answers.shift() ?? [] }));
    await service.load();
    await service.others();
    expect(api.revisit).toHaveBeenLastCalledWith(['a', 'b']);
    expect(service.items().map((i) => i.id)).toEqual(['c']);
  });

  it('trims exclude to the newest RevisitExcludeMax ids', async () => {
    const many = Array.from({ length: HIGHLIGHT_LIMIT.RevisitExcludeMax + 10 }, (_, n) =>
      item(`h${n}`),
    );
    const answers = [many, [item('z')]];
    const { service, api } = setup(() => of({ items: answers.shift() ?? [] }));
    await service.load();
    await service.others();
    const sent = vi.mocked(api.revisit).mock.lastCall?.[0] ?? [];
    expect(sent).toHaveLength(HIGHLIGHT_LIMIT.RevisitExcludeMax);
    expect(sent.at(-1)).toBe(`h${many.length - 1}`);
  });

  it('starts over when nothing else is left', async () => {
    const answers = [[item('a')], [], [item('a')]];
    const { service, api } = setup(() => of({ items: answers.shift() ?? [] }));
    await service.load();
    await service.others();
    expect(api.revisit).toHaveBeenCalledTimes(3);
    expect(vi.mocked(api.revisit).mock.lastCall?.[0]).toEqual([]);
    expect(service.items().map((i) => i.id)).toEqual(['a']);
  });

  it('leaves the group out when the request fails', async () => {
    const { service } = setup(() => throwError(() => new Error('down')));
    await service.load();
    expect(service.loaded()).toBe(true);
    expect(service.shown()).toBe(false);
  });
});
