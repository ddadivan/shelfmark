import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  HIGHLIGHT_ORIGIN,
  LINK_SHARE_LIMIT,
  SHARE_TOKEN_PATTERN,
  type UpdateLinkShareRequest,
} from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../../core/auth/auth.store';
import { MockHighlightsData } from '../../../highlights/mock/mock-highlights-data';
import { MockLinkShareApi } from './mock-link-share.api';
import { MockLinkShareData } from './mock-link-share-data';
import { MOCK_LINK_SHARES_STORAGE_KEY } from './models/mock-link-shares-storage-key.const';

function setup(user: { id: string; name: string; isDemo: boolean } | null = null) {
  localStorage.removeItem(MOCK_LINK_SHARES_STORAGE_KEY);
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthStore,
        useValue: { user: signal(user ?? { id: 'u1', name: 'Sam Rivers', isDemo: false }) },
      },
    ],
  });
  const highlights = TestBed.inject(MockHighlightsData);
  // The first link with at least two own highlights.
  const own = highlights.listItems().filter((item) => item.origin === HIGHLIGHT_ORIGIN.Own);
  const linkId = own.find(
    (item) => own.filter((other) => other.linkId === item.linkId).length >= 2,
  )?.linkId;
  if (linkId === undefined) throw new Error('The mock library has no link with two highlights');
  const ids = own.filter((item) => item.linkId === linkId).map((item) => item.id);
  return {
    api: TestBed.inject(MockLinkShareApi),
    highlights,
    data: TestBed.inject(MockLinkShareData),
    linkId,
    ids,
  };
}

async function status(promise: Promise<unknown>): Promise<number> {
  try {
    await promise;
    return 0;
  } catch (error) {
    return error instanceof HttpErrorResponse ? error.status : -1;
  }
}

function request(
  ids: string[],
  patch: Partial<UpdateLinkShareRequest> = {},
): UpdateLinkShareRequest {
  return { highlightIds: ids, showNotes: true, showName: true, showDigest: false, ...patch };
}

describe('MockLinkShareApi', () => {
  afterEach(() => localStorage.removeItem(MOCK_LINK_SHARES_STORAGE_KEY));

  it('answers "not shared" with the defaults, then creates one share with a stable token', async () => {
    const { api, linkId, ids } = setup();
    expect(await firstValueFrom(api.get(linkId))).toEqual({
      enabled: false,
      token: null,
      path: null,
      highlightIds: [],
      showNotes: true,
      showName: true,
      showDigest: false,
      updatedAt: null,
    });

    const created = await firstValueFrom(api.put(linkId, request(ids)));
    expect(created.enabled).toBe(true);
    expect(created.token).toMatch(SHARE_TOKEN_PATTERN);
    expect(created.path).toBe(`/s/${created.token}`);
    expect([...created.highlightIds].sort()).toEqual([...ids].sort());

    // Editing the picks and switches changes the same link: the token stays.
    const changed = await firstValueFrom(
      api.put(linkId, request([ids[0] ?? ''], { showNotes: false, showName: false })),
    );
    expect(changed.token).toBe(created.token);
    expect(changed.highlightIds).toEqual([ids[0]]);
    expect(changed).toMatchObject({ showNotes: false, showName: false, showDigest: false });
    expect(await firstValueFrom(api.get(linkId))).toEqual(changed);
  });

  it('needs a pick, takes only own highlights of that link, and 404s for anything else', async () => {
    const { api, highlights, linkId, ids } = setup();
    expect(await status(firstValueFrom(api.put(linkId, request([]))))).toBe(400);
    expect(await status(firstValueFrom(api.put(linkId, request(['nope']))))).toBe(404);
    expect(await status(firstValueFrom(api.put('unknown-link', request(ids))))).toBe(404);
    expect(await status(firstValueFrom(api.get('unknown-link')))).toBe(404);

    // A highlight of another link is not an own highlight of this one.
    const other = highlights
      .listItems()
      .find((item) => item.origin === HIGHLIGHT_ORIGIN.Own && item.linkId !== linkId);
    expect(await status(firstValueFrom(api.put(linkId, request([other?.id ?? '']))))).toBe(404);

    // A received copy is not shareable either.
    const received = {
      ...highlights.itemsOf(linkId)[0]!,
      id: 'received-1',
      origin: HIGHLIGHT_ORIGIN.Received,
    };
    highlights.setItems(linkId, [...highlights.itemsOf(linkId), received]);
    expect(await status(firstValueFrom(api.put(linkId, request(['received-1']))))).toBe(404);
    expect(await firstValueFrom(api.get(linkId))).toMatchObject({ enabled: false });
  });

  it('stops at once and for good: the token is gone and a new share has a new one', async () => {
    const { api, data, linkId, ids } = setup();
    const first = await firstValueFrom(api.put(linkId, request(ids)));
    await firstValueFrom(api.stop(linkId));
    expect(data.byToken(first.token ?? '')).toBeUndefined();
    expect(await firstValueFrom(api.get(linkId))).toMatchObject({ enabled: false, token: null });
    // Idempotent.
    await firstValueFrom(api.stop(linkId));
    const again = await firstValueFrom(api.put(linkId, request(ids)));
    expect(again.token).not.toBe(first.token);
  });

  it('refuses demo accounts (403) and a 101st shared article (409)', async () => {
    const demo = setup({ id: 'demo', name: 'Demo', isDemo: true });
    expect(await status(firstValueFrom(demo.api.put(demo.linkId, request(demo.ids))))).toBe(403);
    TestBed.resetTestingModule();

    const { api, data, linkId, ids } = setup();
    const filler = Array.from({ length: LINK_SHARE_LIMIT.PerUserMax }, (_, index) => ({
      token: `${String(index).padStart(22, 'a')}`,
      linkId: `other-${index}`,
      ownerId: 'u1',
      ownerName: 'Sam',
      highlightIds: ['x'],
      showNotes: true,
      showName: true,
      showDigest: false,
      updatedAt: '2026-12-01T00:00:00.000Z',
      snapshot: {
        title: 't',
        url: 'https://x.example',
        host: 'x.example',
        minutes: null,
        items: [],
        digest: null,
      },
    }));
    data.save(filler);
    expect(await status(firstValueFrom(api.put(linkId, request(ids))))).toBe(409);
  });

  it('keeps the picks after a reload gave the highlights new ids (found again by passage)', async () => {
    const { api, highlights, data, linkId, ids } = setup();
    const created = await firstValueFrom(api.put(linkId, request(ids)));
    // A reload re-seeds the mock highlights with new ids; the stored share still holds the old ones.
    highlights.setItems(
      linkId,
      highlights.itemsOf(linkId).map((item) => ({ ...item, id: `reloaded-${item.id}` })),
    );
    const after = await firstValueFrom(api.get(linkId));
    expect(after.token).toBe(created.token);
    expect(after.highlightIds).toHaveLength(ids.length);
    expect(after.highlightIds.every((id) => id.startsWith('reloaded-'))).toBe(true);
    expect(data.byLink(linkId)?.snapshot.items).toHaveLength(ids.length);
  });
});
