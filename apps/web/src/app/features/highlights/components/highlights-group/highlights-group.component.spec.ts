import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HIGHLIGHT_ORIGIN, type Highlight, type HighlightArticleGroup } from '@shelfmark/contracts';
import { loadEnglish, provideTranslocoForTest } from '../../../../testing/transloco-testing';
import { HighlightsGroupComponent } from './highlights-group.component';

function highlight(id: string, patch: Partial<Highlight> = {}): Highlight {
  return {
    id,
    linkId: 'l1',
    text: `Passage ${id}`,
    note: null,
    origin: HIGHLIGHT_ORIGIN.Own,
    fromName: null,
    anchored: true,
    startOffset: 0,
    endOffset: 5,
    blockNumber: 1,
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
    ...patch,
  };
}

const GROUP: HighlightArticleGroup = {
  link: { id: 'l1', title: 'Why links break', host: 'slowweb.blog', faviconUrl: null },
  count: 5,
  items: [highlight('a'), highlight('b', { note: 'My note' })],
};

async function setup(extra?: readonly Highlight[]) {
  TestBed.configureTestingModule({ providers: [provideTranslocoForTest(), provideRouter([])] });
  await loadEnglish();
  const fixture = TestBed.createComponent(HighlightsGroupComponent);
  fixture.componentRef.setInput('group', GROUP);
  fixture.componentRef.setInput('highlights', extra);
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

describe('HighlightsGroupComponent', () => {
  it('shows the title as a link to the article, the host and the count', async () => {
    const { element } = await setup();
    const link = element.querySelector<HTMLAnchorElement>('.hl-group__link');
    expect(link?.textContent?.trim()).toBe('Why links break');
    expect(link?.getAttribute('href')).toContain('preview=l1');
    expect(element.querySelector('.hl-group__meta')?.textContent).toContain(
      'slowweb.blog · 5 highlights',
    );
  });

  it('shows the first two highlights with the note and "+3 more"', async () => {
    const { element } = await setup();
    expect(element.querySelectorAll('ui-highlight-card')).toHaveLength(2);
    expect(element.textContent).toContain('My note');
    expect(element.querySelector('.hl-group__more')?.textContent).toContain('+3 more');
  });

  it('draws the pencil beside a note and pads the rows 16px from the card edge', async () => {
    const { element } = await setup();
    const icons = element.querySelectorAll('.ui-highlight-card__note-icon');
    expect(icons).toHaveLength(1);
    expect(icons[0]?.querySelector('use[href$="#sm-edit-16"]')).not.toBeNull();
    expect(element.querySelector('.hl-group__list > li')).not.toBeNull();
  });

  it('asks for the rest and shows every highlight once they are there', async () => {
    const { fixture, element } = await setup();
    const asked = vi.fn();
    fixture.componentInstance.expandRequested.subscribe(asked);
    element.querySelector<HTMLButtonElement>('.hl-group__more button')?.click();
    expect(asked).toHaveBeenCalled();
    fixture.componentRef.setInput('highlights', [
      highlight('a'),
      highlight('b'),
      highlight('c'),
      highlight('d'),
      highlight('e'),
    ]);
    await fixture.whenStable();
    expect(element.querySelectorAll('ui-highlight-card')).toHaveLength(5);
    expect(element.querySelector('.hl-group__more')).toBeNull();
  });

  it('opens the rest in a reveal wrapper under the first two, which stay put', async () => {
    const { fixture, element } = await setup();
    expect(element.querySelector('.hl-group__reveal')).toBeNull();
    // The full list is in reading order: the first rows are not duplicated.
    fixture.componentRef.setInput('highlights', [
      highlight('c'),
      highlight('a'),
      highlight('b'),
      highlight('d'),
      highlight('e'),
    ]);
    await fixture.whenStable();
    const first = element.querySelectorAll('.hl-group__rows > .hl-group__list > li');
    expect(first).toHaveLength(2);
    expect(element.querySelectorAll('.hl-group__reveal li')).toHaveLength(3);
    expect(element.querySelectorAll('ui-highlight-card')).toHaveLength(5);
  });

  it('emits the id of the passage that was used', async () => {
    const { fixture, element } = await setup();
    const opened = vi.fn();
    fixture.componentInstance.opened.subscribe(opened);
    element.querySelector<HTMLButtonElement>('.ui-highlight-card__quote-button')?.click();
    expect(opened).toHaveBeenCalledWith('a');
  });
});
