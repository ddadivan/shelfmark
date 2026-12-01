import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastService } from '@shelfmark/ui';
import { Subject, of, throwError } from 'rxjs';
import { mockHttpError } from '../../../core/api/mock-http-error';
import { AuthStore } from '../../../core/auth/auth.store';
import { STORAGE_KEY } from '../../../core/storage/models/storage-key.const';
import { loadEnglish, provideTranslocoForTest } from '../../../testing/transloco-testing';
import { SHARED_HIGHLIGHTS_API } from '../models/shared-highlights-api.const';
import type { SharedHighlightsApi } from '../models/shared-highlights-api.interface';
import { SessionScope } from '../../../core/auth/session-scope.service';
import { PENDING_TTL_MS, PendingSharedSave } from './pending-shared-save.service';

const TOKEN = 'sampleToken-sampleToke';

async function setup(
  save: SharedHighlightsApi['save'] = () => of({ linkId: 'l1', created: true, added: 2 }),
  signedIn = true,
) {
  const user = signal(signedIn ? { name: 'Ada' } : null);
  const api = { page: vi.fn(), save: vi.fn(save) };
  const show = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      provideRouter([]),
      { provide: ToastService, useValue: { show } },
      { provide: SHARED_HIGHLIGHTS_API, useValue: api },
      {
        provide: AuthStore,
        useValue: {
          user,
          isSignedIn: computed(() => user() !== null),
          ensureLoaded: () => Promise.resolve(),
        },
      },
    ],
  });
  await loadEnglish();
  return { pending: TestBed.inject(PendingSharedSave), api, show, user };
}

describe('PendingSharedSave', () => {
  afterEach(() => sessionStorage.removeItem(STORAGE_KEY.PendingSharedSave));

  it('keeps the token in sessionStorage under the registered key, and only a token', async () => {
    const { pending } = await setup();
    pending.remember('not a token');
    expect(pending.token()).toBeNull();
    pending.remember(TOKEN);
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY.PendingSharedSave) ?? '{}')).toMatchObject(
      {
        token: TOKEN,
      },
    );
    expect(localStorage.getItem(STORAGE_KEY.PendingSharedSave)).toBeNull();
    expect(pending.token()).toBe(TOKEN);
  });

  it('saves once after sign-in and forgets the entry', async () => {
    const { pending, api, show } = await setup();
    pending.remember(TOKEN);
    await pending.resume('Sam');
    expect(api.save).toHaveBeenCalledWith(TOKEN);
    expect(pending.token()).toBeNull();
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Saved to Unsorted with Sam’s 2 highlights' }),
    );
    await pending.resume('Sam');
    expect(api.save).toHaveBeenCalledTimes(1);
  });

  it('waits for the sign-in: a guest keeps the entry and nothing is saved', async () => {
    const { pending, api, user } = await setup(undefined, false);
    pending.remember(TOKEN);
    await pending.resume();
    expect(api.save).not.toHaveBeenCalled();
    expect(pending.token()).toBe(TOKEN);
    user.set({ name: 'Ada' });
    await pending.resume();
    expect(api.save).toHaveBeenCalledTimes(1);
  });

  it('forgets the entry when the save fails, and says why', async () => {
    const { pending, show } = await setup(() => throwError(() => mockHttpError(409)));
    pending.remember(TOKEN);
    await pending.resume();
    expect(pending.token()).toBeNull();
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Your shelf is full. Delete a link to make room.' }),
    );
  });

  it('is one save when the page and the shell both ask at once', async () => {
    const answer = new Subject<{ linkId: string; created: boolean; added: number }>();
    const { pending, api } = await setup(() => answer);
    pending.remember(TOKEN);
    const first = pending.resume('Sam');
    const second = pending.resume();
    await vi.waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    answer.next({ linkId: 'l1', created: true, added: 1 });
    answer.complete();
    await Promise.all([first, second]);
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(pending.token()).toBeNull();
  });

  it('drops a stored value that is not a token', async () => {
    const { pending, api } = await setup();
    sessionStorage.setItem(
      STORAGE_KEY.PendingSharedSave,
      JSON.stringify({ token: 'javascript:alert(1)', ts: Date.now() }),
    );
    await pending.resume();
    expect(api.save).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(STORAGE_KEY.PendingSharedSave)).toBeNull();
  });

  it('waits at most ten minutes for the sign-in, then forgets the entry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { pending, api } = await setup();
      pending.remember(TOKEN);
      vi.setSystemTime(Date.now() + PENDING_TTL_MS - 1000);
      expect(pending.token()).toBe(TOKEN);
      vi.setSystemTime(Date.now() + 2000);
      await pending.resume();
      expect(api.save).not.toHaveBeenCalled();
      expect(sessionStorage.getItem(STORAGE_KEY.PendingSharedSave)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops an entry that is not ours (a bare string, no time)', async () => {
    const { pending, api } = await setup();
    sessionStorage.setItem(STORAGE_KEY.PendingSharedSave, TOKEN);
    await pending.resume();
    expect(api.save).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(STORAGE_KEY.PendingSharedSave)).toBeNull();
  });

  it('is forgotten when the session ends (sign-out) and by clear()', async () => {
    const { pending } = await setup();
    pending.remember(TOKEN);
    TestBed.inject(SessionScope).end();
    expect(pending.token()).toBeNull();
    pending.remember(TOKEN);
    pending.clear();
    expect(pending.token()).toBeNull();
  });
});
