import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import {
  DIGEST_KIND,
  type PublicHighlightsResponse,
  type SaveSharedHighlightsResponse,
} from '@shelfmark/contracts';
import { ToastService } from '@shelfmark/ui';
import { of, throwError, type Observable } from 'rxjs';
import { axeViolations } from '../../../testing/axe';
import { mockHttpError } from '../../core/api/mock-http-error';
import { AuthStore } from '../../core/auth/auth.store';
import { STORAGE_KEY } from '../../core/storage/models/storage-key.const';
import { loadEnglish, provideTranslocoForTest } from '../../testing/transloco-testing';
import { SHARED_HIGHLIGHTS_API } from './models/shared-highlights-api.const';
import { PendingSharedSave } from './services/pending-shared-save.service';
import SharedHighlightsPage from './shared-highlights.page';

const TOKEN = 'sampleToken-sampleToke';
const PAGE: PublicHighlightsResponse = {
  sharedBy: 'Sam',
  updatedAt: '2026-12-01T10:00:00.000Z',
  link: {
    title: 'Why links break, and how to keep what you saved',
    url: 'https://slowweb.blog/why-links-break',
    host: 'slowweb.blog',
    minutes: 6,
    faviconPath: null,
  },
  items: [
    {
      text: 'The address still works, but the page now says something else',
      note: 'This is what happened to my old tutorials.',
    },
    { text: 'Keep a copy of the text you care about', note: null },
  ],
  digest: null,
};
const SAVED: SaveSharedHighlightsResponse = { linkId: 'link-9', created: true, added: 2 };

async function setup(
  options: {
    page?: () => Observable<PublicHighlightsResponse>;
    save?: () => Observable<SaveSharedHighlightsResponse>;
    user?: { name: string } | null;
    token?: string;
  } = {},
) {
  const user = signal(options.user ?? null);
  const show = vi.fn();
  const save = vi.fn(options.save ?? (() => of(SAVED)));
  const pageCall = vi.fn(options.page ?? (() => of(PAGE)));
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      provideRouter([]),
      { provide: ToastService, useValue: { show } },
      {
        provide: SHARED_HIGHLIGHTS_API,
        useValue: { page: pageCall, save },
      },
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
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(SharedHighlightsPage);
  fixture.componentRef.setInput('token', options.token ?? TOKEN);
  await fixture.whenStable();
  await vi.waitFor(() => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Loading the shared page');
  });
  return {
    fixture,
    host: fixture.nativeElement as HTMLElement,
    show,
    save,
    navigate,
    user,
    pageCall,
  };
}

function button(host: HTMLElement, label: string): HTMLElement | undefined {
  return [...host.querySelectorAll<HTMLElement>('button, a')].find((item) =>
    item.textContent?.includes(label),
  );
}

describe('SharedHighlightsPage', () => {
  afterEach(() => {
    document.head.querySelector('meta[name="robots"]')?.remove();
    sessionStorage.removeItem(STORAGE_KEY.PendingSharedSave);
  });

  it('shows the picked passages, the note, the first name and a link to the original, with noindex', async () => {
    const { host } = await setup();
    expect(host.querySelector('h1')?.textContent).toContain('Why links break');
    const by = [...host.querySelectorAll('.shared__by > span')].map((s) => s.textContent?.trim());
    expect(by[0]).toBe('Shared by Sam');
    expect(by[1]).toBe('· 2 highlights');
    expect(host.querySelector('.shared__source')?.textContent).toContain('slowweb.blog');
    expect(host.querySelector('.shared__source')?.textContent).toContain('6 min read');
    const cards = host.querySelectorAll('ui-highlight-card');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.textContent).toContain('The address still works');
    expect(cards[0]?.textContent).toContain('Sam: This is what happened to my old tutorials.');
    expect(cards[1]?.textContent).not.toContain('Sam:');
    const read = button(host, 'Read the article');
    expect(read?.getAttribute('href')).toBe('https://slowweb.blog/why-links-break');
    expect(read?.getAttribute('target')).toBe('_blank');
    expect(read?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(host.textContent).toContain('Short passages quoted from slowweb.blog');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex, nofollow',
    );
  });

  it('is a guest page: Start your own shelf and the invitation, no way back to a shelf', async () => {
    const { host } = await setup();
    expect(button(host, 'Start your own shelf')?.getAttribute('href')).toBe('/sign-in');
    expect(host.textContent).toContain('Keep what you read.');
    expect(button(host, 'Open my shelf')).toBeUndefined();
  });

  it('leaves the name out while the share hides it, and shows a Digest only when it comes', async () => {
    const { host } = await setup({
      page: () =>
        of({
          ...PAGE,
          sharedBy: null,
          digest: { kind: DIGEST_KIND.KeyPoints, goal: '', points: ['Links rot quietly'] },
        }),
    });
    expect(host.textContent).toContain('Shared on Shelfmark');
    expect(host.textContent).not.toContain('Sam');
    expect(host.querySelector('ui-highlight-card')?.textContent).toContain(
      'This is what happened to my old tutorials.',
    );
    expect(host.querySelector('ui-highlight-card')?.textContent).not.toContain(': This is');
    expect(host.querySelector('.shared__digest h2')?.textContent).toContain('Key points');
    expect(host.querySelector('.shared__digest li')?.textContent).toBe('Links rot quietly');
  });

  it('never makes a link of an address that is not http(s)', async () => {
    const { host } = await setup({
      page: () => of({ ...PAGE, link: { ...PAGE.link, url: 'javascript:alert(1)' } }),
    });
    expect(button(host, 'Read the article')).toBeUndefined();
    expect(host.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it('is one "no longer shared" page for any miss', async () => {
    const { host } = await setup({ page: () => throwError(() => mockHttpError(404)) });
    expect(host.querySelector('h1')?.textContent).toContain('This link is no longer shared');
    expect(host.querySelector('ui-highlight-card')).toBeNull();
    expect(button(host, 'Go to Shelfmark')?.getAttribute('href')).toBe('/');
    expect(button(host, 'Save to my shelf')).toBeUndefined();
  });

  it('is the not-found page without a request for a token that cannot exist', async () => {
    const { host, pageCall } = await setup({ token: 'not-a-token' });
    expect(host.querySelector('h1')?.textContent).toContain('This link is no longer shared');
    expect(pageCall).not.toHaveBeenCalled();
  });

  it('says it could not load, with Try again, on any other failure', async () => {
    const { host } = await setup({ page: () => throwError(() => mockHttpError(500)) });
    expect(host.textContent).toContain('Couldn’t load this page.');
    expect(button(host, 'Try again')).toBeDefined();
    expect(host.querySelector('h1')).toBeNull();
  });

  describe('a guest saving', () => {
    it('signs in first and remembers the page for after', async () => {
      const { host, save, navigate } = await setup();
      button(host, 'Save to my shelf')?.click();
      await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(save).not.toHaveBeenCalled();
      expect(
        JSON.parse(sessionStorage.getItem(STORAGE_KEY.PendingSharedSave) ?? '{}'),
      ).toMatchObject({ token: TOKEN });
      expect(navigate).toHaveBeenCalledWith(['/sign-in'], {
        queryParams: { returnUrl: `/s/${TOKEN}` },
      });
    });

    it('finishes the save after the sign-in, once, and shows Saved', async () => {
      sessionStorage.setItem(
        STORAGE_KEY.PendingSharedSave,
        JSON.stringify({ token: TOKEN, ts: Date.now() }),
      );
      const { host, save, show, fixture } = await setup({ user: { name: 'Ada' } });
      await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(button(host, 'Saved')).toBeDefined();
      });
      expect(show).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Saved to Unsorted with Sam’s 2 highlights' }),
      );
      expect(sessionStorage.getItem(STORAGE_KEY.PendingSharedSave)).toBeNull();
      // Another go finds nothing waiting.
      await TestBed.inject(PendingSharedSave).resume();
      expect(save).toHaveBeenCalledTimes(1);
    });
  });

  describe('a signed-in person', () => {
    it('sees Open my shelf and no invitation', async () => {
      const { host } = await setup({ user: { name: 'Ada' } });
      expect(button(host, 'Open my shelf')?.getAttribute('href')).toBe('/links');
      expect(button(host, 'Start your own shelf')).toBeUndefined();
      expect(host.textContent).not.toContain('Keep what you read.');
    });

    it('saves with the sender’s highlights, says so with Open, and the button reads Saved', async () => {
      const { host, save, show, navigate, fixture } = await setup({ user: { name: 'Ada' } });
      button(host, 'Save to my shelf')?.click();
      await vi.waitFor(() => expect(save).toHaveBeenCalledWith(TOKEN));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(button(host, 'Saved')).toBeDefined();
      });
      expect(button(host, 'Save to my shelf')).toBeUndefined();
      const toast = show.mock.calls[0]?.[0] as {
        title: string;
        action: { label: string; run: () => void };
      };
      expect(toast.title).toBe('Saved to Unsorted with Sam’s 2 highlights');
      expect(toast.action.label).toBe('Open');
      toast.action.run();
      expect(navigate).toHaveBeenCalledWith(['/', 'links'], { queryParams: { preview: 'link-9' } });
    });

    it('says what happened when the save does not work, and offers it again', async () => {
      const { host, show } = await setup({
        user: { name: 'Ada' },
        save: () => throwError(() => mockHttpError(404)),
      });
      button(host, 'Save to my shelf')?.click();
      await vi.waitFor(() =>
        expect(show).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'This link is no longer shared' }),
        ),
      );
      expect(button(host, 'Save to my shelf')).toBeDefined();
    });
  });

  it('has no accessibility violations', async () => {
    const { host } = await setup({
      page: () =>
        of({
          ...PAGE,
          digest: { kind: DIGEST_KIND.KeyPoints, goal: '', points: ['Links rot quietly'] },
        }),
    });
    expect(await axeViolations(host)).toEqual([]);
  });
});
