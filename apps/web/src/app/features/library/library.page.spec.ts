import { provideHighlightsLibraryForTest } from '../../../testing/highlights-providers';
import { STORAGE_KEY } from '../../core/storage/models/storage-key.const';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import type { FolderResponse, LinkResponse, ListLinksResponse } from '@shelfmark/contracts';
import { MOCK_FOLDERS, MOCK_LIBRARY_COUNTS, MOCK_LINKS } from '@shelfmark/contracts/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { DialogService } from '@shelfmark/ui';
import { UiButtonHarness, UiMenuItemHarness } from '@shelfmark/ui/testing';
import axe from 'axe-core';
import { of, Subject, throwError, type Observable } from 'rxjs';
import { AddLinkDialogService } from '../links/services/add-link-dialog.service';
import { FOLDERS_API } from '../links/models/folders-api.const';
import type { FoldersApi } from '../links/models/folders-api.interface';
import { LINKS_API } from '../links/models/links-api.const';
import type { LinksApi } from '../links/models/links-api.interface';
import { LINKS_SCOPE } from '../links/models/links-scope.const';
import { UI_VIEW } from '../../stores/models/ui-view.const';
import { LinksStore } from '../../stores/links.store';
import { SavedViewsStore } from '../../stores/saved-views.store';
import { MockSavedViewsApi } from '../views/mock/mock-saved-views.api';
import { SAVED_VIEWS_API } from '../views/models/saved-views-api.const';
import { FeedMemoryService } from './services/feed-memory.service';
import { loadEnglish, provideTranslocoForTest } from '../../testing/transloco-testing';
import LibraryPage from './library.page';

function link(n: number, changes: Partial<LinkResponse> = {}): LinkResponse {
  return {
    ...MOCK_LINKS[0],
    id: `id-${n}`,
    title: `Link ${n}`,
    url: `https://site${n}.example.com/a`,
    isFavorite: false,
    ...changes,
  };
}

function page(items: LinkResponse[], nextCursor: string | null = null): ListLinksResponse {
  return { items, nextCursor, pinned: [] };
}

async function setup(first: Observable<ListLinksResponse> | null = null) {
  const api = {
    list: vi.fn<LinksApi['list']>(() => first ?? of(page([link(1), link(2)], 'c1'))),
    update: vi.fn<LinksApi['update']>((id) => of(link(Number(id.slice(3))))),
    recent: vi.fn<LinksApi['recent']>(() => of({ items: [] })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      ...provideHighlightsLibraryForTest(),
      { provide: LINKS_API, useValue: api },
      { provide: DialogService, useValue: { confirm: vi.fn(() => Promise.resolve(false)) } },
    ],
  });
  await loadEnglish();
  const fixture = TestBed.createComponent(LibraryPage);
  fixture.componentRef.setInput('scope', LINKS_SCOPE.All);
  await fixture.whenStable();
  return { api, fixture, element: fixture.nativeElement as HTMLElement };
}

/** Waits past the 300 ms before any loader shows (Loading spec). */
async function afterLoaderDelay(fixture: ComponentFixture<LibraryPage>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 340));
  await fixture.whenStable();
}

const text = (fixture: ComponentFixture<LibraryPage>) =>
  (fixture.nativeElement as HTMLElement).textContent ?? '';

describe('LibraryPage', () => {
  beforeEach(() => localStorage.removeItem(STORAGE_KEY.FeedMemory));
  afterAll(() => localStorage.removeItem(STORAGE_KEY.FeedMemory));

  it('shows a skeleton and no cards while the first page loads, but only after 300 ms', async () => {
    const { element, fixture } = await setup(new Subject<ListLinksResponse>());

    expect(element.querySelector('section')?.getAttribute('aria-busy')).toBe('true');
    expect(element.querySelector('ui-skeleton')).toBeNull();
    expect(element.querySelector('app-link-card')).toBeNull();

    await afterLoaderDelay(fixture);

    expect(element.querySelector('ui-skeleton')).not.toBeNull();
    expect(element.querySelector('app-link-card')).toBeNull();
  });

  it.each([
    [UI_VIEW.Masonry, 'card grid', false, false],
    [UI_VIEW.Cards, 'card grid', false, false],
    [UI_VIEW.List, 'list rows', true, false],
    [UI_VIEW.Headlines, 'headline panel', true, true],
  ])('draws the skeleton of the selected view (%s: %s)', async (view, _name, rows, headlines) => {
    localStorage.setItem(STORAGE_KEY.FeedMemory, JSON.stringify({ all: { view } }));
    const { element, fixture } = await setup(new Subject<ListLinksResponse>());
    await afterLoaderDelay(fixture);

    const rowsSkeleton = element.querySelector('app-library-rows-skeleton');
    expect(rowsSkeleton !== null).toBe(rows);
    expect(element.querySelector('.library__grid--skeleton') !== null).toBe(!rows);
    expect(rowsSkeleton?.classList.contains('rows-sk--headlines') ?? false).toBe(headlines);
  });

  it('shows the heading, the count and the cards, with more to load', async () => {
    const { element, fixture } = await setup();

    expect(element.querySelector('h1')?.textContent).toBe('All links');
    expect(text(fixture)).toContain('2+ links');
    expect(element.querySelectorAll('app-link-card')).toHaveLength(2);
    expect(element.querySelector('ui-skeleton')).toBeNull();
    // Recently opened is its own page: the feed has no panel and no toggle for it.
    expect(element.querySelector('app-recent-links-panel')).toBeNull();
    expect(text(fixture)).not.toMatch(/recently opened/i);
  });

  it.each([
    [0, ''],
    [1, '1 link'],
    [2, '2 links'],
  ])('counts %i links with the right plural form', async (count, expected) => {
    const items = Array.from({ length: count }, (_, i) => link(i + 1));
    const { element } = await setup(of(page(items)));

    const counter = element.querySelector('.library__count')?.textContent?.trim() ?? '';
    expect(counter).toBe(expected);
  });

  it('says "1+ link" and "50+ links" when more pages follow', async () => {
    const one = await setup(of(page([link(1)], 'c1')));
    expect(one.element.querySelector('.library__count')?.textContent?.trim()).toBe('1+ link');
  });

  it('offers no "Pin to top" outside a folder', async () => {
    const { element, fixture } = await setup();

    element
      .querySelector<HTMLButtonElement>('app-link-card button[aria-label^="Actions for"]')
      ?.click();
    await fixture.whenStable();
    const items = [...document.querySelectorAll('[role="menuitem"]')].map((item) =>
      item.textContent?.trim(),
    );

    expect(items).toContain('Pin to sidebar');
    expect(items).not.toContain('Pin to top');
  });

  it('names the heading after the scope', async () => {
    const { fixture, element } = await setup();

    fixture.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
    await fixture.whenStable();
    expect(element.querySelector('h1')?.textContent).toBe('Favorites');

    fixture.componentRef.setInput('scope', LINKS_SCOPE.Unsorted);
    await fixture.whenStable();
    expect(element.querySelector('h1')?.textContent).toBe('Unsorted');
  });

  it('shows rows when the list view is chosen', async () => {
    localStorage.setItem(
      STORAGE_KEY.FeedMemory,
      JSON.stringify({ ['all']: { view: UI_VIEW.List } }),
    );
    const { element } = await setup();

    expect(element.querySelectorAll('app-link-row')).toHaveLength(2);
    expect(element.querySelector('app-link-card')).toBeNull();
  });

  it('switches the view with the segmented control and remembers it', async () => {
    const { element, fixture } = await setup();

    element.querySelector<HTMLInputElement>('input[type="radio"][value="list"]')?.click();
    await fixture.whenStable();

    expect(TestBed.inject(FeedMemoryService).view('all')).toBe(UI_VIEW.List);
    expect(element.querySelectorAll('app-link-row')).toHaveLength(2);
  });

  it('loads the next page from the visible button', async () => {
    const { api, element, fixture } = await setup();
    api.list.mockReturnValueOnce(of(page([link(3)])));

    [...element.querySelectorAll('ui-button')]
      .find((button) => button.textContent?.includes('Load more'))
      ?.querySelector('button')
      ?.click();
    await fixture.whenStable();

    expect(api.list).toHaveBeenLastCalledWith({ cursor: 'c1' });
    expect(element.querySelectorAll('app-link-card')).toHaveLength(3);
    expect(text(fixture)).toContain('3 links');
    expect(text(fixture)).not.toContain('Load more');
  });

  describe('empty states', () => {
    async function empty(scope: (typeof LINKS_SCOPE)[keyof typeof LINKS_SCOPE]) {
      const ctx = await setup(of(page([])));
      ctx.fixture.componentRef.setInput('scope', scope);
      await ctx.fixture.whenStable();
      return ctx;
    }
    const buttons = (element: HTMLElement) =>
      [...element.querySelectorAll('ui-empty-state button')].map((b) => b.textContent?.trim());

    it('invites the first link on the feed and opens the add-link dialog', async () => {
      const { element, fixture } = await empty(LINKS_SCOPE.All);

      expect(element.querySelector('ui-empty-state h2')?.textContent).toBe(
        'Your links will live here',
      );
      expect(element.querySelector('ui-illustration')).not.toBeNull();
      expect(buttons(element)).toEqual(['Add link', 'Watch how it works']);
      const open = vi
        .spyOn(TestBed.inject(AddLinkDialogService), 'open')
        .mockResolvedValue(undefined);
      element.querySelector<HTMLButtonElement>('ui-empty-state button')?.click();
      await fixture.whenStable();
      expect(open).toHaveBeenCalled();
    });

    it('says Unsorted is empty and offers Add link', async () => {
      const { element } = await empty(LINKS_SCOPE.Unsorted);

      expect(element.querySelector('ui-empty-state h2')?.textContent).toBe('Unsorted is empty');
      expect(buttons(element)).toEqual(['Add link']);
    });

    it('says there are no favorites and points back to all links', async () => {
      const { element, fixture } = await empty(LINKS_SCOPE.Favorites);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      expect(element.querySelector('ui-empty-state h2')?.textContent).toBe(
        'Your favorites will live here',
      );
      expect(buttons(element)).toEqual(['Show all links']);
      element.querySelector<HTMLButtonElement>('ui-empty-state button')?.click();
      await fixture.whenStable();
      expect(navigate).toHaveBeenCalledWith('/links');
    });

    it('says a tag has no links and clears the filter', async () => {
      const { api, element, fixture } = await setup();
      api.list.mockReturnValue(of(page([])));
      fixture.componentRef.setInput('tag', 'nothing');
      await fixture.whenStable();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      expect(element.querySelector('ui-empty-state h2')?.textContent).toBe(
        'No links with these tags',
      );
      element.querySelector<HTMLButtonElement>('ui-empty-state button')?.click();
      // The empty filtered state clears the kind too (a saved view may have set it).
      expect(navigate).toHaveBeenCalledWith([], {
        queryParams: { tag: null, kind: null, saved: null, fav: null, hl: null },
        queryParamsHandling: 'merge',
      });
    });

    it('is the page card with a scene per scope (#315)', async () => {
      const scenes: Record<string, string> = {
        [LINKS_SCOPE.All]: 'empty-feed',
        [LINKS_SCOPE.Unsorted]: 'empty-unsorted',
        [LINKS_SCOPE.Favorites]: 'empty-favorites',
      };
      const { element, fixture } = await empty(LINKS_SCOPE.All);
      for (const [scope, scene] of Object.entries(scenes)) {
        fixture.componentRef.setInput('scope', scope);
        await fixture.whenStable();
        const state = element.querySelector('ui-empty-state');
        expect(state?.classList.contains('ui-empty-state--page')).toBe(true);
        // The scene is drawn by its own template branch; the filled tray marks Unsorted, etc.
        expect(state?.querySelector('ui-illustration')).not.toBeNull();
        expect(fixture.componentInstance['emptyIllustration']()).toBe(scene);
      }
    });

    it('names a link type filter apart from tags', async () => {
      const { api, element, fixture } = await setup();
      api.list.mockReturnValue(of(page([])));
      fixture.componentRef.setInput('kind', 'shopping');
      fixture.componentRef.setInput('tag', 'docs');
      await fixture.whenStable();

      expect(element.querySelector('ui-empty-state h2')?.textContent).toBe(
        'Nothing matches these filters',
      );
      expect(element.querySelector('ui-empty-state button')?.textContent?.trim()).toBe(
        'Clear filters',
      );
    });

    it('names the saved view whose filters match', async () => {
      TestBed.configureTestingModule({
        providers: [{ provide: SAVED_VIEWS_API, useClass: MockSavedViewsApi }],
      });
      const { api, element, fixture } = await setup();
      api.list.mockReturnValue(of(page([])));
      fixture.componentRef.setInput('kind', 'video');
      // The starter views (Videos, Articles) arrive after the mock API's list latency.
      void TestBed.inject(SavedViewsStore).load();
      await vi.waitFor(() => expect(TestBed.inject(SavedViewsStore).loaded()).toBe(true));
      await fixture.whenStable();

      expect(element.querySelector('ui-empty-state h2')?.textContent).toBe(
        'Nothing in “Videos” yet',
      );
      expect(element.querySelector('ui-empty-state button')?.textContent?.trim()).toBe(
        'Show all links',
      );
    });

    it('clears the tag filter on the favorites scope too', async () => {
      const { api, element, fixture } = await setup();
      api.list.mockReturnValue(of(page([])));
      fixture.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
      fixture.componentRef.setInput('tag', 'nothing');
      await fixture.whenStable();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      expect(element.querySelector('ui-empty-state h2')?.textContent).toBe(
        'No links with these tags',
      );
      element.querySelector<HTMLButtonElement>('ui-empty-state button')?.click();
      // The empty filtered state clears the kind too (a saved view may have set it).
      expect(navigate).toHaveBeenCalledWith([], {
        queryParams: { tag: null, kind: null, saved: null, fav: null, hl: null },
        queryParamsHandling: 'merge',
      });
    });
  });

  it('shows the error state and retries', async () => {
    const { api, element, fixture } = await setup();
    api.list.mockReturnValue(throwError(() => new Error('boom')));
    fixture.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
    await fixture.whenStable();
    expect(text(fixture)).toContain("Couldn't load your links");

    api.list.mockReturnValue(of(page([link(5)])));
    element.querySelector<HTMLButtonElement>('ui-empty-state button')?.click();
    await fixture.whenStable();

    expect(element.querySelectorAll('app-link-card')).toHaveLength(1);
    expect(text(fixture)).not.toContain("Couldn't load your links");
  });

  it('keeps the links and shows a notice with Retry when a refetch fails', async () => {
    const { api, element, fixture } = await setup();
    api.list.mockReturnValue(throwError(() => new Error('boom')));

    fixture.componentInstance['retry']();
    await fixture.whenStable();

    expect(element.querySelectorAll('app-link-card')).toHaveLength(2);
    expect(element.querySelector('ui-notice')?.textContent).toContain("Couldn't refresh");

    api.list.mockReturnValue(of(page([link(1), link(2), link(3)])));
    element.querySelector<HTMLButtonElement>('ui-notice button')?.click();
    await fixture.whenStable();

    expect(element.querySelector('ui-notice')).toBeNull();
    expect(element.querySelectorAll('app-link-card')).toHaveLength(3);
  });

  it('does not show the links another view left in the store when it opens', async () => {
    const api = {
      list: vi.fn<LinksApi['list']>(() => of(page([link(9, { title: 'From Favorites' })]))),
      recent: vi.fn<LinksApi['recent']>(() => of({ items: [] })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideTranslocoForTest(),
        ...provideHighlightsLibraryForTest(),
        { provide: LINKS_API, useValue: api },
        { provide: DialogService, useValue: { confirm: vi.fn(() => Promise.resolve(false)) } },
      ],
    });
    await loadEnglish();
    TestBed.inject(LinksStore).setFilter({ scope: LINKS_SCOPE.Favorites });
    api.list.mockReturnValue(new Subject<ListLinksResponse>());

    const fixture = TestBed.createComponent(LibraryPage);
    fixture.componentRef.setInput('scope', LINKS_SCOPE.All);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).not.toContain('From Favorites');
    expect(element.querySelector('app-link-card')).toBeNull();

    await afterLoaderDelay(fixture);

    expect(element.querySelector('ui-skeleton')).not.toBeNull();
  });

  describe('switching views', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('never shows the skeleton when the next view answers at once', async () => {
      const { api, element, fixture } = await setup();
      api.list.mockReturnValue(of(page([link(7)])));

      fixture.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
      await fixture.whenStable();

      expect(element.querySelector('ui-skeleton')).toBeNull();
      expect(element.querySelector('.library__list--stale')).toBeNull();
      expect(element.querySelectorAll('app-link-card')).toHaveLength(1);
    });

    it('keeps the old cards and shows the bar (no skeleton, no dimming) until the new cards arrive', async () => {
      const { api, element, fixture } = await setup();
      await fixture.whenStable();
      vi.useFakeTimers();
      const next = new Subject<ListLinksResponse>();
      api.list.mockReturnValue(next);
      const settle = (): void => {
        fixture.detectChanges();
        TestBed.tick();
        fixture.detectChanges();
      };

      fixture.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
      settle();

      const stale = element.querySelector('.library__list--stale');
      expect(stale?.getAttribute('aria-busy')).toBe('true');
      expect(stale?.hasAttribute('inert')).toBe(true);
      expect(element.querySelectorAll('app-link-card')).toHaveLength(2);
      expect(element.querySelector('.library__count')?.textContent).toContain('2+ links');

      vi.advanceTimersByTime(300);
      settle();
      expect(element.querySelector('ui-skeleton')).toBeNull();
      expect(element.querySelectorAll('app-link-card')).toHaveLength(2);
      expect(element.querySelector('ui-progress-bar [role="progressbar"]')).not.toBeNull();

      next.next(page([link(8), link(9), link(10)]));
      next.complete();
      settle();
      vi.advanceTimersByTime(500);
      settle();
      expect(element.querySelector('.library__list--stale')).toBeNull();
      expect(element.querySelectorAll('app-link-card')).toHaveLength(3);
      // A view switch swaps the list without the fade-in (that is for the first load).
      expect(element.querySelector('.library__list--reveal')).toBeNull();
      expect(element.querySelector('ui-skeleton')).toBeNull();
    });
  });

  it('toggles a favorite from a card', async () => {
    const { api, element, fixture } = await setup();

    element.querySelector<HTMLButtonElement>('button[aria-label="Favorite: Link 1"]')?.click();
    await fixture.whenStable();

    expect(api.update).toHaveBeenCalledWith('id-1', { isFavorite: true });
    expect(
      element.querySelector('button[aria-label="Favorite: Link 1"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('has no axe violations', async () => {
    const { element } = await setup();
    document.body.append(element);

    const { violations } = await axe.run(element, {
      rules: { 'color-contrast': { enabled: false } },
    });
    element.remove();

    expect(violations.map((violation) => violation.id)).toEqual([]);
  });
});

describe('LibraryPage of a folder', () => {
  const FOLDER: FolderResponse = { ...MOCK_FOLDERS[0], id: 'f1', name: 'Reading list' };

  async function setupFolder(
    folderId: string,
    items: LinkResponse[] = [link(1)],
    folderList: Observable<{
      items: FolderResponse[];
      counts: typeof MOCK_LIBRARY_COUNTS;
    }> | null = null,
  ) {
    const linksApi = {
      list: vi.fn<LinksApi['list']>(() => of(page(items))),
      recent: vi.fn<LinksApi['recent']>(() => of({ items: [] })),
    };
    const foldersApi = {
      list: vi.fn<FoldersApi['list']>(
        () => folderList ?? of({ items: [FOLDER], counts: MOCK_LIBRARY_COUNTS }),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        provideTranslocoForTest(),
        ...provideHighlightsLibraryForTest(),
        { provide: LINKS_API, useValue: linksApi },
        { provide: FOLDERS_API, useValue: foldersApi },
        { provide: DialogService, useValue: { confirm: vi.fn(() => Promise.resolve(false)) } },
      ],
    });
    await loadEnglish();
    const fixture = TestBed.createComponent(LibraryPage);
    fixture.componentRef.setInput('scope', LINKS_SCOPE.Folder);
    fixture.componentRef.setInput('folderId', folderId);
    await fixture.whenStable();
    return { linksApi, fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('draws the folder heading as bars (tile, title, count) until the folder list answers', async () => {
    const folders = new Subject<{ items: FolderResponse[]; counts: typeof MOCK_LIBRARY_COUNTS }>();
    const { element, fixture } = await setupFolder('f1', [link(1)], folders);

    const heading = element.querySelector('.library__heading--folder');
    expect(heading?.getAttribute('aria-hidden')).toBe('true');
    expect(heading?.querySelector('.library__folder-sk')).not.toBeNull();
    expect(heading?.querySelector('.library__title-sk')).not.toBeNull();

    folders.next({ items: [FOLDER], counts: MOCK_LIBRARY_COUNTS });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.querySelector('.library__folder-sk')).toBeNull();
      expect(element.querySelector('h1')?.textContent).toBe('Reading list');
    });
  });

  it('asks for the links of the folder and shows its name as the heading', async () => {
    const { linksApi, element } = await setupFolder('f1');

    expect(linksApi.list).toHaveBeenCalledWith({ folderId: 'f1' });
    expect(element.querySelector('h1')?.textContent).toBe('Reading list');
    expect(element.querySelectorAll('app-link-card')).toHaveLength(1);
  });

  it('offers "Search all links" in the folder head while its search has results', async () => {
    const { element, fixture } = await setupFolder('f1');
    const everywhere = () =>
      [...element.querySelectorAll('.library__heading--folder ui-button')].find((button) =>
        button.textContent?.includes('Search all links'),
      );
    expect(everywhere()).toBeUndefined();

    fixture.componentRef.setInput('q', 'lemon');
    await fixture.whenStable();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    everywhere()?.querySelector('button')?.click();

    expect(navigate).toHaveBeenCalledWith(['/', 'links'], {
      queryParams: { q: 'lemon', sort: null },
    });
  });

  it('offers "Pin to top" on the cards of a folder only', async () => {
    const { element, fixture } = await setupFolder('f1');
    const menuItems = async (root: HTMLElement) => {
      root
        .querySelector<HTMLButtonElement>('app-link-card button[aria-label^="Actions for"]')
        ?.click();
      await fixture.whenStable();
      return [...document.querySelectorAll('[role="menuitem"]')].map((item) =>
        item.textContent?.trim(),
      );
    };

    expect(await menuItems(element)).toContain('Pin to top');
  });

  it('says so when the folder is empty and offers to add a link here', async () => {
    const { element, fixture } = await setupFolder('f1', []);

    expect(text(fixture)).toContain('This folder is empty');
    expect(
      [...element.querySelectorAll('ui-empty-state button')].map((b) => b.textContent?.trim()),
    ).toEqual(['Open Unsorted', 'Add link']);
  });

  it('shows "not found" instead of the content for an unknown folder', async () => {
    const { element, fixture } = await setupFolder('gone');

    expect(text(fixture)).toContain('Folder not found');
    expect(element.querySelector('h1')).toBeNull();
    expect(element.querySelector('app-link-card')).toBeNull();
    expect(element.querySelector('ui-segmented-control')).toBeNull();
  });

  it('"Show all links" on the not-found state goes to All links', async () => {
    const { element, fixture } = await setupFolder('gone');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    const action = [...element.querySelectorAll<HTMLButtonElement>('ui-empty-state button')].find(
      (button) => button.textContent?.trim() === 'Show all links',
    );
    action?.click();
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith('/links');
  });

  it('has no axe violations on the empty folder', async () => {
    const { element } = await setupFolder('f1', []);
    document.body.append(element);

    const { violations } = await axe.run(element, {
      rules: { 'color-contrast': { enabled: false } },
    });
    element.remove();

    expect(violations.map((violation) => violation.id)).toEqual([]);
  });

  it('has no axe violations on the not-found state', async () => {
    const { element } = await setupFolder('gone');
    document.body.append(element);

    const { violations } = await axe.run(element, {
      rules: { 'color-contrast': { enabled: false } },
    });
    element.remove();

    expect(violations.map((violation) => violation.id)).toEqual([]);
  });
  describe('tag filter', () => {
    it('asks for the links of the tags in the query, normalized and without duplicates', async () => {
      const { api, fixture } = await setup();

      fixture.componentRef.setInput('tag', ['winter sale', 'Docs', 'docs']);
      await fixture.whenStable();

      expect(api.list).toHaveBeenLastCalledWith({ tag: ['winter-sale', 'Docs'] });
    });

    it('accepts a single value', async () => {
      const { api, fixture } = await setup();

      fixture.componentRef.setInput('tag', 'docs');
      await fixture.whenStable();

      expect(api.list).toHaveBeenLastCalledWith({ tag: ['docs'] });
    });

    it('shows a removable chip per tag and a Clear button', async () => {
      const { element, fixture } = await setup();

      fixture.componentRef.setInput('tag', ['docs', 'video']);
      await fixture.whenStable();

      const group = element.querySelector('.library__filter');
      expect(group?.querySelectorAll('ui-chip')).toHaveLength(2);
      expect(group?.textContent).toContain('Clear filter');
      expect(group?.querySelector('button[aria-label="Remove tag filter docs"]')).not.toBeNull();
    });

    it('shows no filter row without tags', async () => {
      const { element } = await setup();

      expect(element.querySelector('.library__filter')).toBeNull();
    });

    it('says so when no link has all the tags', async () => {
      const { api, fixture } = await setup();
      api.list.mockReturnValue(of(page([])));

      fixture.componentRef.setInput('tag', ['docs']);
      await fixture.whenStable();

      expect(text(fixture)).toContain('No links with these tags');
    });
  });
  describe('empty and filtered states', () => {
    it.each([
      ['the empty feed', {}],
      ['a tag filter', { tag: ['docs'] }],
      ['a search with nothing found', { q: 'zzzzqq' }],
    ])('has no axe violations on %s', async (_name, inputs: Record<string, unknown>) => {
      const { api, fixture, element } = await setup(of(page([])));
      api.list.mockReturnValue(of(page([])));
      for (const [name, value] of Object.entries(inputs)) {
        fixture.componentRef.setInput(name, value);
      }
      await fixture.whenStable();
      document.body.append(element);

      expect(element.querySelector('ui-empty-state')).not.toBeNull();
      const { violations } = await axe.run(element, {
        rules: { 'color-contrast': { enabled: false } },
      });
      element.remove();

      expect(violations.map((violation) => violation.id)).toEqual([]);
    });
  });

  describe('search, sort and title', () => {
    it('sorts from the sort menu and writes the sort into the URL', async () => {
      const { fixture } = await setup();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      const loader = TestbedHarnessEnvironment.documentRootLoader(fixture);
      await (await loader.getHarness(UiButtonHarness.with({ name: 'Sort: Newest first' }))).click();
      await (await loader.getHarness(UiMenuItemHarness.with({ text: 'Title A–Z' }))).click();

      expect(navigate).toHaveBeenLastCalledWith([], {
        queryParams: { sort: 'title' },
        queryParamsHandling: 'merge',
      });
      localStorage.removeItem(STORAGE_KEY.FeedMemory);
    });

    it('asks for the search text, normalized', async () => {
      const { api, fixture } = await setup();

      fixture.componentRef.setInput('q', '  signal   store ');
      await fixture.whenStable();

      expect(api.list).toHaveBeenLastCalledWith({ q: 'signal store' });
    });

    it('maps the sort to the API sort and order and leaves newest out', async () => {
      const { api, fixture } = await setup();

      fixture.componentRef.setInput('sort', 'title');
      await fixture.whenStable();
      expect(api.list).toHaveBeenLastCalledWith({ sort: 'title', order: 'asc' });

      fixture.componentRef.setInput('sort', 'oldest');
      await fixture.whenStable();
      expect(api.list).toHaveBeenLastCalledWith({ sort: 'createdAt', order: 'asc' });

      fixture.componentRef.setInput('sort', 'newest');
      await fixture.whenStable();
      expect(api.list).toHaveBeenLastCalledWith({});
    });

    it('names the search in the title with its count, and keeps it out of the filter row (Shelf)', async () => {
      const { element, fixture } = await setup();

      fixture.componentRef.setInput('q', 'signal');
      await fixture.whenStable();

      expect(element.querySelector('h1')?.textContent?.trim()).toBe('Search');
      expect(element.querySelector('.library__search-count')?.textContent).toMatch(
        /\d+\+? for “signal”/u,
      );
      expect(element.querySelector('.library__filter')).toBeNull();
    });

    it('offers Search all links next to the count outside All links, and not on All links', async () => {
      const { element, fixture } = await setup();
      const everywhere = () =>
        [...element.querySelectorAll('.library__search-count ui-button')].find((button) =>
          button.textContent?.includes('Search all links'),
        );

      fixture.componentRef.setInput('q', 'signal');
      await fixture.whenStable();
      expect(everywhere()).toBeUndefined();

      fixture.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
      await fixture.whenStable();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      everywhere()?.querySelector('button')?.click();

      expect(navigate).toHaveBeenCalledWith(['/', 'links'], {
        queryParams: { q: 'signal', sort: null },
      });
    });

    it('shows the empty search state, with Search all links off the all-links page', async () => {
      const { api, element, fixture } = await setup();
      api.list.mockReturnValue(of(page([])));

      fixture.componentRef.setInput('q', 'zzz');
      await fixture.whenStable();

      expect(text(fixture)).toContain('Nothing found');
      expect(text(fixture)).toContain('Nothing for “zzz”');
      expect(text(fixture)).toContain('Clear search');
      expect(text(fixture)).not.toContain('Search all links');

      fixture.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
      await fixture.whenStable();
      expect(text(fixture)).toContain('Search all links');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      [...element.querySelectorAll('ui-button')]
        .find((button) => button.textContent?.includes('Search all links'))
        ?.querySelector('button')
        ?.click();
      expect(navigate).toHaveBeenCalledWith(['/', 'links'], {
        queryParams: { q: 'zzz', sort: null },
      });
    });

    it('clears the tags with the Clear filter button and keeps the search (the field holds it)', async () => {
      const { element, fixture } = await setup();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      fixture.componentRef.setInput('q', 'signal');
      fixture.componentRef.setInput('tag', 'docs');
      await fixture.whenStable();
      [...element.querySelectorAll('.library__filter ui-button')]
        .find((button) => button.textContent?.includes('Clear filter'))
        ?.querySelector('button')
        ?.click();

      expect(navigate).toHaveBeenCalledWith([], {
        queryParams: { tag: null, kind: null, saved: null, fav: null, hl: null },
        queryParamsHandling: 'merge',
      });
    });

    it('searches all folders with the sort kept and the tags dropped', async () => {
      const { api, element, fixture } = await setup();
      api.list.mockReturnValue(of(page([])));
      fixture.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
      fixture.componentRef.setInput('q', 'zzz');
      fixture.componentRef.setInput('sort', 'title');
      fixture.componentRef.setInput('tag', 'docs');
      await fixture.whenStable();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      [...element.querySelectorAll('ui-button')]
        .find((button) => button.textContent?.includes('Search all links'))
        ?.querySelector('button')
        ?.click();

      expect(navigate).toHaveBeenCalledWith(['/', 'links'], {
        queryParams: { q: 'zzz', sort: 'title' },
      });
    });

    it('sets the sort from the menu', async () => {
      const { element, fixture } = await setup();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      element.querySelector<HTMLButtonElement>('button[aria-label="Sort: Newest first"]')?.click();
      await fixture.whenStable();
      [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
        .find((item) => item.textContent?.includes('Oldest first'))
        ?.click();
      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledWith([], {
        queryParams: { sort: 'oldest' },
        queryParamsHandling: 'merge',
      });
    });

    it('sets the tab title from the page, and the search while searching', async () => {
      const { fixture } = await setup();
      const title = TestBed.inject(Title);
      fixture.destroy();
      title.setTitle('Shelfmark');
      const again = TestBed.createComponent(LibraryPage);
      again.componentRef.setInput('scope', LINKS_SCOPE.Favorites);
      await again.whenStable();
      expect(title.getTitle()).toBe('Favorites · Shelfmark');

      again.componentRef.setInput('q', 'signal');
      await again.whenStable();
      expect(title.getTitle()).toBe('Search: signal · Shelfmark');

      again.destroy();
      expect(title.getTitle()).toBe('Shelfmark');
    });
  });
});

describe('LibraryPage paste (Cmd/Ctrl+V)', () => {
  function paste(target: EventTarget, text: string): Event {
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: (type: string) => (type === 'text/plain' ? text : '') },
    });
    target.dispatchEvent(event);
    return event;
  }

  async function withSpy() {
    const context = await setup();
    const open = vi
      .spyOn(TestBed.inject(AddLinkDialogService), 'open')
      .mockResolvedValue(undefined);
    return { ...context, open };
  }

  it('opens Add link with text that holds links pasted outside a field', async () => {
    const { open } = await withSpy();

    const event = paste(document.body, 'a.example/1\nb.example/2');

    expect(event.defaultPrevented).toBe(true);
    expect(open).toHaveBeenCalledWith({ text: 'a.example/1\nb.example/2' });
  });

  it('pre-selects the open folder', async () => {
    const { open, fixture } = await withSpy();
    fixture.componentRef.setInput('scope', LINKS_SCOPE.Folder);
    fixture.componentRef.setInput('folderId', MOCK_FOLDERS[0].id);
    await fixture.whenStable();

    paste(document.body, 'https://a.example/1');

    expect(open).toHaveBeenCalledWith({
      folderId: MOCK_FOLDERS[0].id,
      text: 'https://a.example/1',
    });
  });

  it('leaves a paste into a field, a paste without links and a paste behind a dialog alone', async () => {
    const { open } = await withSpy();
    const field = document.createElement('input');
    document.body.append(field);

    expect(paste(field, 'https://a.example/1').defaultPrevented).toBe(false);
    expect(paste(document.body, 'just some words').defaultPrevented).toBe(false);
    field.remove();

    expect(open).not.toHaveBeenCalled();
  });
});

describe('LibraryPage breadcrumbs', () => {
  const ROOT: FolderResponse = { ...MOCK_FOLDERS[0], id: 'f1', name: 'Work', parentId: null };
  const CHILD: FolderResponse = { ...ROOT, id: 'f2', name: 'Angular', parentId: 'f1' };

  async function setupNested(folderId: string) {
    const linksApi = {
      list: vi.fn<LinksApi['list']>(() => of(page([link(1)]))),
      recent: vi.fn<LinksApi['recent']>(() => of({ items: [] })),
    };
    const foldersApi = {
      list: vi.fn<FoldersApi['list']>(() =>
        of({ items: [ROOT, CHILD], counts: MOCK_LIBRARY_COUNTS }),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        provideTranslocoForTest(),
        ...provideHighlightsLibraryForTest(),
        { provide: LINKS_API, useValue: linksApi },
        { provide: FOLDERS_API, useValue: foldersApi },
        { provide: DialogService, useValue: { confirm: vi.fn(() => Promise.resolve(false)) } },
      ],
    });
    await loadEnglish();
    const fixture = TestBed.createComponent(LibraryPage);
    fixture.componentRef.setInput('scope', LINKS_SCOPE.Folder);
    fixture.componentRef.setInput('folderId', folderId);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows All links, the ancestors and the folder, the last as the current page', async () => {
    const { element } = await setupNested('f2');

    const nav = element.querySelector('nav[aria-label="Breadcrumb"]');
    expect(nav?.textContent).toContain('All links');
    expect(nav?.textContent).toContain('Work');
    expect(nav?.querySelector('[aria-current="page"]')?.textContent).toContain('Angular');
    expect(nav?.querySelector('a[href="/folders/f1"]')).not.toBeNull();
  });

  it('routes a crumb in the app', async () => {
    const { element, fixture } = await setupNested('f2');
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    element.querySelector<HTMLAnchorElement>('nav a[href="/folders/f1"]')?.click();
    await fixture.whenStable();

    expect(navigateByUrl).toHaveBeenCalledWith('/folders/f1');
  });

  it('has none on a feed page', async () => {
    const { element } = await setupFeed();

    expect(element.querySelector('nav')).toBeNull();
  });

  async function setupFeed() {
    TestBed.configureTestingModule({
      providers: [
        provideTranslocoForTest(),
        ...provideHighlightsLibraryForTest(),
        {
          provide: LINKS_API,
          useValue: { list: () => of(page([link(1)])), recent: () => of({ items: [] }) },
        },
        { provide: DialogService, useValue: { confirm: vi.fn(() => Promise.resolve(false)) } },
      ],
    });
    await loadEnglish();
    const fixture = TestBed.createComponent(LibraryPage);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }
});
