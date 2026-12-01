import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AI_ERROR_MESSAGE, DIGEST_LIMIT, type LinkDigest } from '@shelfmark/contracts';
import { of, throwError } from 'rxjs';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { AiSettingsStore } from '../../../ai/services/ai-settings.store';
import { DIGEST_API } from '../models/digest-api.const';
import type { DigestApi } from '../models/digest-api.interface';
import { DIGEST_CONFLICT_MESSAGE } from '../models/digest-conflict-message.const';
import { DigestStore } from './digest.store';

const stored: LinkDigest = {
  kind: 'key-points',
  goal: '',
  points: ['One', 'Two'],
  quoteIds: ['h1'],
  source: 'ai',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function setup(overrides: Partial<DigestApi> = {}, saved: LinkDigest | null = stored) {
  const api = {
    get: vi.fn(() => of(saved)),
    put: vi.fn((_: string, request: Parameters<DigestApi['put']>[1]) =>
      of({ ...request, updatedAt: '2026-12-02T00:00:00.000Z' }),
    ),
    remove: vi.fn(() => of(undefined)),
    draft: vi.fn(() =>
      of({
        status: 'ready' as const,
        digest: { ...stored, points: ['Drafted A', 'Drafted B'], quoteIds: [] },
      }),
    ),
    ...overrides,
  } satisfies DigestApi;
  const settings = { refresh: vi.fn(() => Promise.resolve()) };
  TestBed.configureTestingModule({
    providers: [
      DigestStore,
      { provide: DIGEST_API, useValue: api },
      { provide: AiSettingsStore, useValue: settings },
    ],
  });
  const store = TestBed.inject(DigestStore);
  store.bind('link-1');
  return { store, api, settings };
}

async function loaded(overrides: Partial<DigestApi> = {}, saved: LinkDigest | null = stored) {
  const kit = setup(overrides, saved);
  await kit.store.ensureLoaded();
  return kit;
}

describe('DigestStore', () => {
  it('reads the stored Digest into the editor once', async () => {
    const { store, api } = await loaded();
    await store.ensureLoaded();
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(store.points()).toEqual(['One', 'Two']);
    expect(store.quoteIds()).toEqual(['h1']);
    expect(store.isSaved()).toBe(true);
    expect(store.dirty()).toBe(false);
  });

  it('shares one read between callers, so a point added meanwhile waits for it', async () => {
    const { store, api } = setup();
    await Promise.all([store.ensureLoaded(), store.ensureLoaded()]);
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(store.load()).toBe('ready');
  });

  it('starts empty without a stored Digest and blocks saving after a failed load', async () => {
    const empty = await loaded({}, null);
    expect(empty.store.points()).toEqual([]);
    expect(empty.store.canSave()).toBe(false);
    TestBed.resetTestingModule();
    const failing = setup({ get: () => throwError(() => mockHttpError(500)) });
    await failing.store.ensureLoaded();
    expect(failing.store.load()).toBe('failed');
    failing.store.addPoint('Typed');
    expect(failing.store.canSave()).toBe(false);
    expect(await failing.store.save()).toBe(false);
  });

  it('edits, adds and removes points and marks them as the person’s own', async () => {
    const { store } = await loaded();
    store.editPoint(0, 'One, edited');
    expect(store.points()[0]).toBe('One, edited');
    expect(store.source()).toBe('user');
    expect(store.dirty()).toBe(true);
    expect(store.addPoint('Three')).toBe(true);
    store.removePoint(1);
    expect(store.points()).toEqual(['One, edited', 'Three']);
  });

  it('stops adding at PointsMax and cuts a point at PointMax', async () => {
    const { store } = await loaded({}, null);
    for (let i = 0; i < DIGEST_LIMIT.PointsMax; i++) {
      expect(store.addPoint('x')).toBe(true);
    }
    expect(store.addPoint('x')).toBe(false);
    store.editPoint(0, 'y'.repeat(DIGEST_LIMIT.PointMax + 20));
    expect(store.points()[0]).toHaveLength(DIGEST_LIMIT.PointMax);
  });

  it('ticks quotes up to QuotesMax', async () => {
    const { store } = await loaded({}, null);
    for (let i = 0; i < DIGEST_LIMIT.QuotesMax + 2; i++) {
      store.toggleQuote(`h${i}`);
    }
    expect(store.quoteIds()).toHaveLength(DIGEST_LIMIT.QuotesMax);
    store.toggleQuote('h0');
    expect(store.quoteIds()).not.toContain('h0');
    expect(store.addQuote('h99')).toBe(true);
  });

  it('saves the editor, then shows Saved', async () => {
    const { store, api } = await loaded();
    store.addPoint('Three');
    store.editPoint(2, ' Three ');
    expect(store.canSave()).toBe(true);
    expect(await store.save()).toBe(true);
    expect(api.put).toHaveBeenCalledWith('link-1', {
      kind: 'key-points',
      goal: '',
      points: ['One', 'Two', 'Three'],
      quoteIds: ['h1'],
      source: 'user',
    });
    expect(store.isSaved()).toBe(true);
  });

  it('removes the stored Digest when no point is left', async () => {
    const { store, api } = await loaded();
    store.removePoint(1);
    store.removePoint(0);
    expect(store.canSave()).toBe(true);
    expect(await store.save()).toBe(true);
    expect(api.remove).toHaveBeenCalledWith('link-1');
    expect(store.saved()).toBeNull();
  });

  it('keeps the editor when saving fails', async () => {
    const { store } = await loaded({ put: () => throwError(() => mockHttpError(500)) });
    store.addPoint('Three');
    expect(await store.save()).toBe(false);
    expect(store.points()).toHaveLength(3);
    expect(store.saving()).toBe(false);
    expect(store.canSave()).toBe(true);
  });

  it('drafts points of the chosen kind, marks them as the AI’s and refreshes the allowance', async () => {
    const { store, api, settings } = await loaded();
    store.setKind('summary');
    expect(await store.draft()).toBe(true);
    expect(api.draft).toHaveBeenCalledWith('link-1', { kind: 'summary' });
    expect(store.points()).toEqual(['Drafted A', 'Drafted B']);
    expect(store.source()).toBe('ai');
    expect(store.notice()).toBeNull();
    expect(settings.refresh).toHaveBeenCalled();
  });

  it('needs a goal for the goal kind and sends it', async () => {
    const { store, api } = await loaded();
    store.setKind('goal');
    expect(store.canDraft()).toBe(false);
    store.setGoal('  decide  ');
    expect(store.canDraft()).toBe(true);
    await store.draft();
    expect(api.draft).toHaveBeenCalledWith('link-1', { kind: 'goal', goal: 'decide' });
  });

  it('says failed and quota in a notice and leaves the points alone', async () => {
    const failed = await loaded({ draft: () => of({ status: 'failed' as const }) });
    expect(await failed.store.draft()).toBe(false);
    expect(failed.store.notice()).toBe('failed');
    expect(failed.store.points()).toEqual(['One', 'Two']);
    TestBed.resetTestingModule();
    const quota = await loaded({ draft: () => of({ status: 'quota' as const }) });
    await quota.store.draft();
    expect(quota.store.notice()).toBe('quota');
  });

  it('tells a 409 for AI off, no copy and another question apart', async () => {
    const conflict = (message: string) => ({
      draft: () => throwError(() => mockHttpError(409, message)),
    });
    const off = await loaded(conflict(AI_ERROR_MESSAGE.AiOff));
    await off.store.draft();
    expect(off.store.notice()).toBe('off');
    TestBed.resetTestingModule();
    const noCopy = await loaded(conflict(DIGEST_CONFLICT_MESSAGE.NoCopy));
    await noCopy.store.draft();
    expect(noCopy.store.notice()).toBe('no-copy');
    TestBed.resetTestingModule();
    const busy = await loaded(conflict(DIGEST_CONFLICT_MESSAGE.Busy));
    await busy.store.draft();
    expect(busy.store.notice()).toBe('busy');
    TestBed.resetTestingModule();
    const broken = await loaded({
      draft: () => throwError(() => new HttpErrorResponse({ status: 500 })),
    });
    await broken.store.draft();
    expect(broken.store.notice()).toBe('failed');
  });

  it('hands back the unsaved points of the link it leaves, and nothing when there are none', async () => {
    const { store, api } = await loaded();
    expect(store.bind('link-2')).toBeNull();
    await store.ensureLoaded();
    store.addPoint('Typed, not saved');
    const lost = store.bind('link-3');
    expect(lost?.linkId).toBe('link-2');
    expect(lost?.request.points).toEqual(['One', 'Two', 'Typed, not saved']);
    expect(await store.saveDiscarded(lost!)).toBe(true);
    expect(api.put).toHaveBeenCalledWith('link-2', lost?.request);
  });

  it('forgets the editor for another link and reads that one afresh', async () => {
    const { store, api } = await loaded();
    store.addPoint('Unsaved');
    store.bind('link-2');
    expect(store.points()).toEqual([]);
    expect(store.load()).toBe('idle');
    await store.ensureLoaded();
    expect(api.get).toHaveBeenLastCalledWith('link-2');
  });
});
