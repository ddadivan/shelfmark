import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  HIGHLIGHT_ORIGIN,
  type Highlight,
  type HighlightArticleGroup,
  type HighlightListItem,
} from '@shelfmark/contracts';
import { of } from 'rxjs';
import { provideHighlightsLibraryForTest } from '../../../testing/highlights-providers';
import { loadEnglish, provideTranslocoForTest } from '../../testing/transloco-testing';
import { axeViolations } from '../../../testing/axe';
import { HIGHLIGHTS_API } from '../reader/highlights/models/highlights-api.const';
import type { HighlightsLibraryApi } from './models/highlights-library-api.interface';
import HighlightsPageComponent from './highlights.page';

function highlight(id: string, text = `Passage ${id}`): Highlight {
  return {
    id,
    linkId: 'l1',
    text,
    note: null,
    origin: HIGHLIGHT_ORIGIN.Own,
    fromName: null,
    anchored: true,
    startOffset: 0,
    endOffset: 4,
    blockNumber: 1,
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
  };
}

const GROUP: HighlightArticleGroup = {
  link: { id: 'l1', title: 'Why links break', host: 'slowweb.blog', faviconUrl: null },
  count: 4,
  items: [highlight('a'), highlight('b')],
};
const ITEM: HighlightListItem = { ...highlight('n'), link: GROUP.link };

async function setup(
  api: Partial<HighlightsLibraryApi> = {},
  inputs: Record<string, unknown> = {},
) {
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      provideRouter([]),
      ...provideHighlightsLibraryForTest({
        summary: () => of({ highlights: 24, articles: 9 }),
        articles: () => of({ groups: [GROUP], nextCursor: null, total: 4, articles: 1 }),
        list: () => of({ items: [ITEM], nextCursor: null }),
        ...api,
      }),
      {
        provide: HIGHLIGHTS_API,
        useValue: { list: () => of({ items: [highlight('a'), highlight('b'), highlight('c')] }) },
      },
    ],
  });
  await loadEnglish();
  const fixture = TestBed.createComponent(HighlightsPageComponent);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  await fixture.whenStable();
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  return { fixture, element: fixture.nativeElement as HTMLElement, navigate };
}

describe('HighlightsPageComponent', () => {
  it('shows the title, the lead from the counts and the groups by article', async () => {
    const { element } = await setup();
    expect(element.querySelector('h1')?.textContent).toBe('Highlights');
    expect(element.querySelector('.highlights__lead')?.textContent).toContain(
      '24 passages you marked in 9 articles.',
    );
    expect(element.querySelectorAll('app-highlights-group')).toHaveLength(1);
  });

  it('names the search field with a (visually hidden, as on the board) label and offers the two groupings', async () => {
    const { element } = await setup();
    const label = element.querySelector('label');
    expect(label?.textContent).toContain('Search your highlights and notes');
    const radios = [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((radio) => radio.closest('label')?.textContent?.trim())).toEqual([
      'By article',
      'Newest first',
    ]);
    expect(radios[0]?.checked).toBe(true);
  });

  it('lists the newest first, flat, with the article in the meta line, for ?sort=newest', async () => {
    const { element } = await setup({}, { sort: 'newest' });
    expect(element.querySelector('app-highlights-group')).toBeNull();
    expect(element.querySelectorAll('ui-highlight-card')).toHaveLength(1);
    expect(element.querySelector('.ui-highlight-card__meta')?.textContent).toContain(
      'Why links break',
    );
  });

  it('opens the article at the passage that was used', async () => {
    const { element, navigate } = await setup();
    element.querySelector<HTMLButtonElement>('.ui-highlight-card__quote-button')?.click();
    expect(navigate).toHaveBeenCalledWith(['/', 'links'], {
      queryParams: { preview: 'l1', highlight: 'a' },
    });
  });

  it('puts the sort in the URL, newest only (by article is the default)', async () => {
    const { element, navigate } = await setup();
    element.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]?.click();
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { sort: 'newest', q: null },
      queryParamsHandling: 'merge',
    });
  });

  it('shows "Nothing matches" for a search without a hit, with Clear search', async () => {
    const { element, navigate } = await setup(
      { articles: () => of({ groups: [], nextCursor: null, total: 0, articles: 0 }) },
      { q: 'zzz' },
    );
    expect(element.querySelector('ui-empty-state')?.textContent).toContain('No highlights match');
    element.querySelector<HTMLButtonElement>('ui-empty-state button')?.click();
    expect(navigate).toHaveBeenCalledWith([], {
      queryParams: { q: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('shows the empty state of a person without highlights', async () => {
    const { element } = await setup({
      articles: () => of({ groups: [], nextCursor: null, total: 0, articles: 0 }),
      summary: () => of({ highlights: 0, articles: 0 }),
    });
    expect(element.querySelector('ui-empty-state')?.textContent).toContain('No highlights yet');
    expect(element.querySelector('.highlights__lead')?.textContent).toContain('collect here');
  });

  it('loads more on request', async () => {
    const articles = vi
      .fn<HighlightsLibraryApi['articles']>()
      .mockReturnValueOnce(of({ groups: [GROUP], nextCursor: 'c', total: 8, articles: 2 }))
      .mockReturnValueOnce(
        of({
          groups: [{ ...GROUP, link: { ...GROUP.link, id: 'l2', title: 'Second' } }],
          nextCursor: null,
          total: 8,
          articles: 2,
        }),
      );
    const { fixture, element } = await setup({ articles });
    const button = [...element.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === 'Load more',
    );
    button?.click();
    await fixture.whenStable();
    expect(element.querySelectorAll('app-highlights-group')).toHaveLength(2);
    expect(element.textContent).not.toContain('Load more');
  });

  it('does not touch the URL after it is destroyed, and a sort change carries the typed search', async () => {
    const { fixture, element, navigate } = await setup();
    vi.useFakeTimers();
    try {
      const field = element.querySelector('input[type="search"]') as HTMLInputElement;
      field.value = 'drift';
      field.dispatchEvent(new Event('input'));
      element.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]?.click();
      expect(navigate).toHaveBeenLastCalledWith([], {
        queryParams: { sort: 'newest', q: 'drift' },
        queryParamsHandling: 'merge',
      });
      navigate.mockClear();
      field.value = 'rot';
      field.dispatchEvent(new Event('input'));
      fixture.destroy();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(navigate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('has no axe violations', async () => {
    const { element } = await setup();
    expect(await axeViolations(element)).toEqual([]);
  });
});
