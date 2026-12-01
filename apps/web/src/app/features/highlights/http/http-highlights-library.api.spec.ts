import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpHighlightsLibraryApi } from './http-highlights-library.api';

function setup() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return {
    api: TestBed.inject(HttpHighlightsLibraryApi),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('HttpHighlightsLibraryApi', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('lists newest first with the search words, the cursor and the limit', () => {
    const { api, http } = setup();
    api.list({ q: ' drift ', cursor: 'c1', limit: 20 }).subscribe();
    const request = http.expectOne((req) => req.url === '/api/highlights');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('q')).toBe('drift');
    expect(request.request.params.get('sort')).toBe('newest');
    expect(request.request.params.get('cursor')).toBe('c1');
    expect(request.request.params.get('limit')).toBe('20');
    request.flush({ items: [], nextCursor: null });
  });

  it('asks for groups by article, and leaves a blank search out', () => {
    const { api, http } = setup();
    api.articles({ q: '  ' }).subscribe();
    const request = http.expectOne((req) => req.url === '/api/highlights');
    expect(request.request.params.get('sort')).toBe('article');
    expect(request.request.params.has('q')).toBe(false);
    request.flush({ groups: [], nextCursor: null, total: 0, articles: 0 });
  });

  it('reads the summary', () => {
    const { api, http } = setup();
    let answer: unknown;
    api.summary().subscribe((value) => (answer = value));
    http.expectOne('/api/highlights/summary').flush({ highlights: 24, articles: 9 });
    expect(answer).toEqual({ highlights: 24, articles: 9 });
  });

  it('repeats the exclude parameter for every id already shown', () => {
    const { api, http } = setup();
    api.revisit(['a', 'b']).subscribe();
    const request = http.expectOne((req) => req.url === '/api/highlights/revisit');
    expect(request.request.params.getAll('exclude')).toEqual(['a', 'b']);
    request.flush({ items: [] });
  });

  it('asks without exclude when nothing was shown', () => {
    const { api, http } = setup();
    api.revisit().subscribe();
    const request = http.expectOne((req) => req.url === '/api/highlights/revisit');
    expect(request.request.params.has('exclude')).toBe(false);
    request.flush({ items: [] });
  });
});
