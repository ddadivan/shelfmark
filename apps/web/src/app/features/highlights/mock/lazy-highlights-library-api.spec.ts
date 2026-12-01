import { Injector, runInInjectionContext } from '@angular/core';
import { firstValueFrom, of } from 'rxjs';
import type { HighlightsLibraryApi } from '../models/highlights-library-api.interface';
import { lazyHighlightsLibraryApi } from './lazy-highlights-library-api';

class Real implements HighlightsLibraryApi {
  list = vi.fn((_query: unknown) => of({ items: [], nextCursor: null }));
  articles = vi.fn((_query: unknown) =>
    of({ groups: [], nextCursor: null, total: 0, articles: 0 }),
  );
  summary = vi.fn(() => of({ highlights: 3, articles: 1 }));
  revisit = vi.fn((_exclude?: readonly string[]) => of({ items: [] }));
}

describe('lazyHighlightsLibraryApi', () => {
  it('loads the implementation on the first call and passes every call through', async () => {
    const injector = Injector.create({ providers: [Real] });
    const real = injector.get(Real);
    const load = vi.fn(() => Promise.resolve(Real));
    const api = runInInjectionContext(injector, () => lazyHighlightsLibraryApi(load));
    expect(load).not.toHaveBeenCalled();
    expect(await firstValueFrom(api.summary())).toEqual({ highlights: 3, articles: 1 });
    await firstValueFrom(api.list({ q: 'a' }));
    await firstValueFrom(api.articles({}));
    await firstValueFrom(api.revisit(['x']));
    expect(real.list).toHaveBeenCalledWith({ q: 'a' });
    expect(real.revisit).toHaveBeenCalledWith(['x']);
    expect(load).toHaveBeenCalled();
  });
});
