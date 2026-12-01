import { TestBed } from '@angular/core/testing';
import type { LinkShareResponse, UpdateLinkShareRequest } from '@shelfmark/contracts';
import { Subject, of, throwError, type Observable } from 'rxjs';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { SessionScope } from '../../../../core/auth/session-scope.service';
import { LINK_SHARE_API } from '../models/link-share-api.const';
import type { LinkShareApi } from '../models/link-share-api.interface';
import { LINK_SHARE_FAILURE } from '../models/link-share-failure.const';
import { LINK_SHARE_OFF } from '../models/link-share-off.const';
import { LinkShareStore } from './link-share.store';

const REQUEST: UpdateLinkShareRequest = {
  highlightIds: ['a', 'b'],
  showNotes: true,
  showName: true,
  showDigest: false,
};

function shareOf(request: UpdateLinkShareRequest): LinkShareResponse {
  return {
    enabled: true,
    token: 'tokentokentokentokento',
    path: '/s/tokentokentokentokento',
    highlightIds: request.highlightIds,
    showNotes: request.showNotes,
    showName: request.showName,
    showDigest: request.showDigest,
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function setup(api: Partial<LinkShareApi> = {}) {
  const fake: LinkShareApi = {
    get: () => of(LINK_SHARE_OFF),
    put: (_id, request) => of(shareOf(request)),
    stop: () => of(undefined),
    ...api,
  };
  TestBed.configureTestingModule({ providers: [{ provide: LINK_SHARE_API, useValue: fake }] });
  return TestBed.inject(LinkShareStore);
}

describe('LinkShareStore', () => {
  it('reads the share of a link and says whether it is on', async () => {
    const store = setup({ get: () => of(shareOf(REQUEST)) });
    expect(await store.load('link-1')).toBe(true);
    expect(store.linkId()).toBe('link-1');
    expect(store.enabled()).toBe(true);
    expect(store.token()).toBe('tokentokentokentokento');
    expect(store.showDigest()).toBe(false);
  });

  it('keeps a failed read apart from a failed change', async () => {
    const store = setup({ get: () => throwError(() => mockHttpError(500)) });
    expect(await store.load('link-1')).toBe(false);
    expect(store.failure()).toBe(LINK_SHARE_FAILURE.Load);
    expect(store.loading()).toBe(false);
  });

  it('creates the share and waits for the server (no optimistic state)', async () => {
    const answer = new Subject<LinkShareResponse>();
    const store = setup({ put: () => answer });
    await store.load('link-1');
    const done = store.put(REQUEST);
    expect(store.busy()).toBe(true);
    expect(store.enabled()).toBe(false);
    answer.next(shareOf(REQUEST));
    answer.complete();
    expect(await done).toBe(true);
    expect(store.busy()).toBe(false);
    expect(store.enabled()).toBe(true);
  });

  it('sends the change that arrives while another is on its way right after it, the last wins', async () => {
    const sent: UpdateLinkShareRequest[] = [];
    const first = new Subject<LinkShareResponse>();
    const store = setup({
      put: (_id, request) => {
        sent.push(request);
        return sent.length === 1 ? first : of(shareOf(request));
      },
    });
    await store.load('link-1');
    const one = store.put(REQUEST);
    void store.put({ ...REQUEST, showNotes: false });
    const last = store.put({ ...REQUEST, showNotes: false, showName: false });
    expect(sent).toHaveLength(1);
    first.next(shareOf(REQUEST));
    first.complete();
    expect(await last).toBe(true);
    expect(await one).toBe(true);
    // The first, then only the newest: the one in between was replaced.
    expect(sent.map((request) => [request.showNotes, request.showName])).toEqual([
      [true, true],
      [false, false],
    ]);
    expect(store.share()?.showName).toBe(false);
  });

  it('keeps the last known share and says why a change failed', async () => {
    const put = vi
      .fn<(id: string, request: UpdateLinkShareRequest) => Observable<LinkShareResponse>>()
      .mockReturnValueOnce(of(shareOf(REQUEST)))
      .mockReturnValueOnce(throwError(() => mockHttpError(409)))
      .mockReturnValueOnce(throwError(() => mockHttpError(403)))
      .mockReturnValueOnce(throwError(() => mockHttpError(500)));
    const store = setup({ put });
    await store.load('link-1');
    expect(await store.put(REQUEST)).toBe(true);
    for (const failure of [
      LINK_SHARE_FAILURE.Limit,
      LINK_SHARE_FAILURE.Demo,
      LINK_SHARE_FAILURE.Save,
    ]) {
      expect(await store.put({ ...REQUEST, showNotes: false })).toBe(false);
      expect(store.failure()).toBe(failure);
      expect(store.share()?.showNotes).toBe(true);
    }
    store.clearFailure();
    expect(store.failure()).toBeNull();
  });

  it('changes only the Digest switch and nothing else', async () => {
    const put = vi.fn((_id: string, request: UpdateLinkShareRequest) => of(shareOf(request)));
    const store = setup({ get: () => of(shareOf(REQUEST)), put });
    await store.load('link-1');
    expect(await store.setShowDigest(true)).toBe(true);
    expect(put).toHaveBeenCalledWith('link-1', { ...REQUEST, showDigest: true });
    expect(store.showDigest()).toBe(true);
  });

  it('has no Digest switch to change without a share', async () => {
    const put = vi.fn();
    const store = setup({ put });
    await store.load('link-1');
    expect(await store.setShowDigest(true)).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });

  it('stops sharing: the share is off again', async () => {
    const stop = vi.fn(() => of(undefined));
    const store = setup({ get: () => of(shareOf(REQUEST)), stop });
    await store.load('link-1');
    expect(await store.stop()).toBe(true);
    expect(stop).toHaveBeenCalledWith('link-1');
    expect(store.enabled()).toBe(false);
    expect(store.token()).toBeNull();
  });

  it('keeps the share when stopping fails', async () => {
    const store = setup({
      get: () => of(shareOf(REQUEST)),
      stop: () => throwError(() => mockHttpError(500)),
    });
    await store.load('link-1');
    expect(await store.stop()).toBe(false);
    expect(store.enabled()).toBe(true);
    expect(store.failure()).toBe(LINK_SHARE_FAILURE.Save);
  });

  it('forgets another link’s share when a link is loaded, and everything when the session ends', async () => {
    const store = setup({
      get: (id) => of(id === 'link-1' ? shareOf(REQUEST) : LINK_SHARE_OFF),
    });
    await store.load('link-1');
    await store.load('link-2');
    expect(store.enabled()).toBe(false);
    await store.load('link-1');
    expect(store.enabled()).toBe(true);
    TestBed.inject(SessionScope).end();
    expect(store.linkId()).toBeNull();
    expect(store.share()).toBeNull();
    expect(store.enabled()).toBe(false);
  });

  it('lets a change on its way finish, drops the queued one and sends nothing after Stop', async () => {
    const sent: UpdateLinkShareRequest[] = [];
    const first = new Subject<LinkShareResponse>();
    const stop = vi.fn(() => of(undefined));
    const store = setup({
      get: () => of(shareOf(REQUEST)),
      put: (_id, request) => {
        sent.push(request);
        return first;
      },
      stop,
    });
    await store.load('link-1');
    const one = store.put({ ...REQUEST, showNotes: false });
    // A rapid toggle queues behind it; then Stop is pressed.
    void store.put({ ...REQUEST, showNotes: false, showName: false });
    const stopped = store.stop();
    expect(store.stopping()).toBe(true);
    // Nothing more is accepted while stopping.
    expect(await store.put(REQUEST)).toBe(false);
    expect(stop).not.toHaveBeenCalled();
    first.next(shareOf(REQUEST));
    first.complete();
    expect(await stopped).toBe(true);
    await one;
    expect(sent).toHaveLength(1);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(store.enabled()).toBe(false);
    expect(store.busy()).toBe(false);
    expect(store.stopping()).toBe(false);
  });

  it('is not busy or stopping after a failed stop, and accepts changes again', async () => {
    const store = setup({
      get: () => of(shareOf(REQUEST)),
      stop: () => throwError(() => mockHttpError(500)),
    });
    await store.load('link-1');
    expect(await store.stop()).toBe(false);
    expect(store.stopping()).toBe(false);
    expect(store.busy()).toBe(false);
    expect(await store.put({ ...REQUEST, showNotes: false })).toBe(true);
  });
});
