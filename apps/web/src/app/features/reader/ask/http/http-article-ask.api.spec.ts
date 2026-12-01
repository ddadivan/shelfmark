import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ARTICLE_ASK_ENDPOINT, type ArticleAskEvent } from '@shelfmark/contracts';
import { HttpArticleAskApi } from './http-article-ask.api';

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    },
  });
}

function collect(api: HttpArticleAskApi) {
  const events: ArticleAskEvent[] = [];
  let error: unknown = null;
  let completed = false;
  api.ask('link/1', { question: 'Why?', history: [] }).subscribe({
    next: (event) => events.push(event),
    error: (caught: unknown) => (error = caught),
    complete: () => (completed = true),
  });
  return {
    events,
    get error() {
      return error;
    },
    get completed() {
      return completed;
    },
  };
}

describe('HttpArticleAskApi', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('posts the request as JSON to the link and reads cite events from a split stream', async () => {
    const fetchFn = vi.fn(
      async () =>
        new Response(
          streamOf([
            'data: {"type":"text","text":"Rot "}\n\ndata: {"type":"ci',
            'te","block":2}\n\n',
          ]),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', fetchFn);
    const result = collect(TestBed.inject(HttpArticleAskApi));
    await vi.waitFor(() => expect(result.completed).toBe(true));
    expect(result.events).toEqual([
      { type: 'text', text: 'Rot ' },
      { type: 'cite', block: 2 },
    ]);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ARTICLE_ASK_ENDPOINT.Ask.replace(':id', 'link%2F1'));
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin' });
    expect(JSON.parse(String(init.body))).toEqual({ question: 'Why?', history: [] });
  });

  it('errors with the status of a refused request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 409 })),
    );
    const result = collect(TestBed.inject(HttpArticleAskApi));
    await vi.waitFor(() => expect(result.error).toBeInstanceOf(HttpErrorResponse));
    expect((result.error as HttpErrorResponse).status).toBe(409);
  });

  it('aborts the request when the subscriber leaves', async () => {
    let signal: AbortSignal | null | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        signal = init.signal;
        return new Response(new ReadableStream<Uint8Array>({ start: () => undefined }), {
          status: 200,
        });
      }),
    );
    const subscription = TestBed.inject(HttpArticleAskApi)
      .ask('link-1', { question: 'Why?', history: [] })
      .subscribe();
    await vi.waitFor(() => expect(signal).toBeDefined());
    subscription.unsubscribe();
    expect(signal?.aborted).toBe(true);
  });
});
