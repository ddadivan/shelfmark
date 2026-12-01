import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HIGHLIGHT_ORIGIN, type HighlightListItem } from '@shelfmark/contracts';
import { of } from 'rxjs';
import { provideHighlightsLibraryForTest } from '../../../../../testing/highlights-providers';
import { axeViolations } from '../../../../../testing/axe';
import { loadEnglish, provideTranslocoForTest } from '../../../../testing/transloco-testing';
import { RevisitHighlights } from '../../services/revisit-highlights.service';
import { RevisitHighlightsComponent } from './revisit-highlights.component';

function item(id: string): HighlightListItem {
  return {
    id,
    linkId: 'l1',
    text: `Passage ${id}`,
    note: id === 'b' ? 'Try on Saturday.' : null,
    origin: HIGHLIGHT_ORIGIN.Own,
    fromName: null,
    anchored: true,
    startOffset: 0,
    endOffset: 5,
    blockNumber: 1,
    createdAt: '2026-10-02T10:00:00.000Z',
    updatedAt: '2026-10-02T10:00:00.000Z',
    link: { id: 'l1', title: 'Sourdough starter', host: 'breadcraft.net', faviconUrl: null },
  };
}

async function setup(items: HighlightListItem[]) {
  const revisit = vi.fn(() => of({ items }));
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      provideRouter([]),
      ...provideHighlightsLibraryForTest({ revisit }),
      RevisitHighlights,
    ],
  });
  await loadEnglish();
  await TestBed.inject(RevisitHighlights).load();
  const fixture = TestBed.createComponent(RevisitHighlightsComponent);
  await fixture.whenStable();
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { fixture, element: fixture.nativeElement as HTMLElement, revisit, navigate };
}

describe('RevisitHighlightsComponent', () => {
  it('renders nothing without highlights', async () => {
    const { element } = await setup([]);
    expect(element.querySelector('section')).toBeNull();
  });

  it('shows the heading with its hint and the cards with note and article line', async () => {
    const { element } = await setup([item('a'), item('b'), item('c')]);
    expect(element.querySelector('h2')?.textContent).toContain('From your highlights');
    expect(element.querySelector('h2')?.textContent).toContain('marked a month ago and earlier');
    expect(element.querySelectorAll('ui-highlight-card')).toHaveLength(3);
    expect(element.textContent).toContain('Try on Saturday.');
    expect(element.querySelector('.ui-highlight-card__meta')?.textContent).toContain(
      'Sourdough starter ·',
    );
  });

  it('asks for others with the ids shown so far', async () => {
    const { element, revisit } = await setup([item('a'), item('b'), item('c')]);
    const others = [...element.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Show others',
    );
    others?.click();
    expect(revisit).toHaveBeenLastCalledWith(['a', 'b', 'c']);
  });

  it('opens the article at the place of the highlight', async () => {
    const { element, navigate } = await setup([item('a')]);
    const open = [...element.querySelectorAll('button')].find((button) =>
      button.getAttribute('aria-label')?.startsWith('Open at this place in'),
    );
    open?.click();
    expect(navigate).toHaveBeenCalledWith(['/', 'links'], {
      queryParams: { preview: 'l1', highlight: 'a' },
    });
  });

  it('has no axe violations', async () => {
    const { element } = await setup([item('a'), item('b')]);
    expect(await axeViolations(element)).toEqual([]);
  });
});
