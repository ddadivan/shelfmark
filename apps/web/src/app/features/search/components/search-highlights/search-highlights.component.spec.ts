import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HIGHLIGHT_ORIGIN, type HighlightListItem } from '@shelfmark/contracts';
import { of } from 'rxjs';
import { provideHighlightsLibraryForTest } from '../../../../../testing/highlights-providers';
import { axeViolations } from '../../../../../testing/axe';
import { loadEnglish, provideTranslocoForTest } from '../../../../testing/transloco-testing';
import { SearchHighlightsComponent } from './search-highlights.component';

function item(id: string, patch: Partial<HighlightListItem> = {}): HighlightListItem {
  return {
    id,
    linkId: 'l1',
    text: 'Content drift is the quieter cousin.',
    note: null,
    origin: HIGHLIGHT_ORIGIN.Own,
    fromName: null,
    anchored: true,
    startOffset: 0,
    endOffset: 5,
    blockNumber: 1,
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
    link: { id: 'l1', title: 'Why links break', host: 'slowweb.blog', faviconUrl: null },
    ...patch,
  };
}

async function setup(
  items: HighlightListItem[],
  nextCursor: string | null = null,
  query = 'drift',
) {
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      provideRouter([]),
      ...provideHighlightsLibraryForTest({ list: () => of({ items, nextCursor }) }),
    ],
  });
  await loadEnglish();
  const fixture = TestBed.createComponent(SearchHighlightsComponent);
  fixture.componentRef.setInput('query', query);
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

describe('SearchHighlightsComponent', () => {
  it('renders nothing while no highlight matches', async () => {
    const { element } = await setup([]);
    expect(element.querySelector('section')).toBeNull();
  });

  it('shows the group with the count, the matches marked and the article line', async () => {
    const { element } = await setup([
      item('a', { note: 'This is what happened to my old tutorials.' }),
      item('b'),
    ]);
    const heading = element.querySelector('h2');
    expect(heading?.textContent).toContain('In your highlights');
    expect(heading?.textContent).toContain('2');
    expect(element.querySelectorAll('.search-highlights__row')).toHaveLength(2);
    // The passage sits on the sage, each match is bold (underlined by the component).
    expect(element.querySelector('ui-highlight mark.ui-highlight__passage')).not.toBeNull();
    expect(element.querySelector('ui-highlight b.ui-highlight__match')?.textContent).toBe('drift');
    expect(element.textContent).toContain('This is what happened to my old tutorials.');
    expect(element.querySelector('.search-highlights__source-text')?.textContent).toContain(
      'Why links break · slowweb.blog',
    );
  });

  it('writes "3+" when more match than shown, and offers Show all in Highlights with the search', async () => {
    const { element } = await setup([item('a'), item('b'), item('c')], 'next');
    expect(element.querySelector('.search-highlights__count')?.textContent?.trim()).toBe('3+');
    const all = element.querySelector<HTMLAnchorElement>('.search-highlights__all');
    expect(all?.textContent).toBe('Show all in Highlights');
    expect(all?.getAttribute('href')).toBe('/highlights?q=drift');
  });

  it('links a row to the article at that place', async () => {
    const { element } = await setup([item('a')]);
    const row = element.querySelector<HTMLAnchorElement>('.search-highlights__row');
    expect(row?.getAttribute('href')).toBe('/links?preview=l1&highlight=a');
    expect(row?.getAttribute('aria-label')).toContain('Open at this place');
  });

  it('has no axe violations', async () => {
    const { element } = await setup([item('a', { note: 'A note' })]);
    expect(await axeViolations(element)).toEqual([]);
  });
});
