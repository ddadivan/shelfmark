import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import type { LinkHighlightsResponse } from '@shelfmark/contracts';
import { UiButtonHarness } from '@shelfmark/ui/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { axeViolations } from '../../../../../../testing/axe';
import { fixtureText, highlightOf } from '../../../../../../testing/highlights-fixture';
import { provideHighlightsForTest } from '../../../../../../testing/highlights-providers';
import { loadEnglish, provideTranslocoForTest } from '../../../../../testing/transloco-testing';
import { STORAGE_KEY } from '../../../../../core/storage/models/storage-key.const';
import { HighlightsStore } from '../../services/highlights.store';
import { HighlightHintComponent } from './highlight-hint.component';

const canonical = fixtureText();
const REQUEST = { startOffset: 0, endOffset: 4, text: canonical.text.slice(0, 4) };

/** Lets the list answer (a promise hop) and the view draw it. */
async function settle(fixture: { whenStable(): Promise<unknown> }): Promise<void> {
  await fixture.whenStable();
  await new Promise<void>((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

async function setup(
  items = [] as ReturnType<typeof highlightOf>[],
  pending?: Subject<LinkHighlightsResponse>,
) {
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      ...provideHighlightsForTest({
        list: () => pending ?? of({ items }),
        create: () => of(highlightOf({ id: 'new', ...REQUEST })),
      }),
    ],
  });
  await loadEnglish();
  const store = TestBed.inject(HighlightsStore);
  store.load('link-1', canonical);
  const fixture = TestBed.createComponent(HighlightHintComponent);
  await settle(fixture);
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, store, element, loader: TestbedHarnessEnvironment.loader(fixture) };
}

describe('HighlightHintComponent', () => {
  afterEach(() => localStorage.clear());

  it('asks the person to select text when the article has no highlights', async () => {
    const { element } = await setup();
    expect(element.querySelector('.hl-hint')?.textContent).toContain(
      'Select any text to highlight it or add a note',
    );
  });

  it('waits for the list: nothing shows while it loads', async () => {
    const pending = new Subject<LinkHighlightsResponse>();
    const { element, fixture } = await setup([], pending);
    expect(element.querySelector('.hl-hint')).toBeNull();
    pending.next({ items: [] });
    await settle(fixture);
    expect(element.querySelector('.hl-hint')).not.toBeNull();
  });

  it('stays away from an article that has highlights, without remembering that', async () => {
    const { element } = await setup([highlightOf()]);
    expect(element.querySelector('.hl-hint')).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY.HighlightHintDismissed)).toBeNull();
  });

  it('closes with the button and is remembered on this device', async () => {
    const { loader, fixture } = await setup();
    const close = await loader.getHarness(UiButtonHarness.with({ label: 'Dismiss the hint' }));
    await close.click();
    await settle(fixture);
    expect(localStorage.getItem(STORAGE_KEY.HighlightHintDismissed)).toBe('1');
    // A new visit (a fresh app) does not show it again.
    TestBed.resetTestingModule();
    const again = await setup();
    expect(again.element.querySelector('.hl-hint')).toBeNull();
  });

  it('is gone for good once the first highlight is made', async () => {
    const { store, fixture } = await setup();
    await store.create(REQUEST, { undo: false });
    await settle(fixture);
    expect(localStorage.getItem(STORAGE_KEY.HighlightHintDismissed)).toBe('1');
    await store.remove(store.items()[0]?.id ?? '');
    TestBed.resetTestingModule();
    const again = await setup();
    expect(again.element.querySelector('.hl-hint')).toBeNull();
  });

  it('has no accessibility violations', async () => {
    const { element } = await setup();
    expect(await axeViolations(element)).toEqual([]);
  });
});
