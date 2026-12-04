import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { TOAST_CLOSE_REASON, ToastService } from '@shelfmark/ui';
import { UiButtonHarness, UiMenuHarness } from '@shelfmark/ui/testing';
import { of } from 'rxjs';
import { axeViolations } from '../../../../../../testing/axe';
import { fixtureText, highlightOf } from '../../../../../../testing/highlights-fixture';
import { provideHighlightsForTest } from '../../../../../../testing/highlights-providers';
import { loadEnglish, provideTranslocoForTest } from '../../../../../testing/transloco-testing';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import { ShareHighlightsActions } from '../../../share/services/share-highlights-actions.service';
import { NotebookService } from '../../services/notebook.service';
import { NotebookHighlightsComponent } from './notebook-highlights.component';

const canonical = fixtureText();
const ROT_AT = canonical.text.indexOf('link rot');
const SOURCE = { title: 'Why links break', url: 'https://slowweb.blog/links' };

async function setup(
  items = [
    highlightOf({ id: 'a', note: 'Why it matters', startOffset: ROT_AT, endOffset: ROT_AT + 8 }),
    highlightOf({
      id: 'gone',
      anchored: false,
      text: 'An old passage',
      note: null,
      blockNumber: null,
    }),
  ],
) {
  const remove = vi.fn(() => of(undefined));
  // Every toast times out at once: a remove's Undo window ends and the request goes out.
  const show = vi.fn(() => ({
    dismiss: vi.fn(),
    closed: Promise.resolve(TOAST_CLOSE_REASON.Timeout),
  }));
  const open = vi.fn(() => Promise.resolve());
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      ...provideHighlightsForTest({
        list: () => of({ items }),
        update: (id, request) => of(highlightOf({ id, note: request.note })),
        remove,
      }),
      { provide: ToastService, useValue: { show } },
      { provide: ShareHighlightsActions, useValue: { open } },
    ],
  });
  await loadEnglish();
  const store = TestBed.inject(HighlightsStore);
  store.load('link-1', canonical);
  const fixture = TestBed.createComponent(NotebookHighlightsComponent);
  fixture.componentRef.setInput('source', SOURCE);
  await fixture.whenStable();
  const loader = TestbedHarnessEnvironment.loader(fixture);
  const overlays = TestbedHarnessEnvironment.documentRootLoader(fixture);
  return {
    fixture,
    store,
    remove,
    show,
    open,
    loader,
    overlays,
    notebook: TestBed.inject(NotebookService),
    element: fixture.nativeElement as HTMLElement,
  };
}

/** The menu that is open now (a closed menu stays in its card, an open one sits in the overlay). */
async function openMenu(overlays: HarnessLoader): Promise<UiMenuHarness> {
  for (const menu of await overlays.getAllHarnesses(UiMenuHarness)) {
    if (await menu.isOpen()) {
      return menu;
    }
  }
  throw new Error('No open menu');
}

describe('NotebookHighlightsComponent', () => {
  it('lists the highlights with their notes and a group for those not in the copy', async () => {
    const { element } = await setup();
    const cards = element.querySelectorAll('ui-highlight-card');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.textContent).toContain('link rot');
    expect(cards[0]?.textContent).toContain('Why it matters');
    expect(cards[0]?.textContent).toContain('Paragraph 2');
    const group = element.querySelector('.notebook-highlights__orphans');
    expect(group?.querySelector('h3')?.textContent).toContain('Not in the current copy');
    expect(group?.textContent).toContain('An old passage');
    // An orphaned passage cannot be shown in the article: no passage button.
    expect(group?.querySelector('.ui-highlight-card__quote-button')).toBeNull();
    expect(await axeViolations(element)).toEqual([]);
  });

  it('says what to do when there are no highlights, and copies nothing', async () => {
    const { element, loader } = await setup([]);
    expect(element.textContent).toContain('No highlights yet');
    const copyAll = await loader.getHarness(UiButtonHarness.with({ text: /Copy all/ }));
    expect(await copyAll.isDisabled()).toBe(true);
  });

  it('opens the Share dialog for this article from the footer', async () => {
    const { element, open, fixture } = await setup();
    const share = [...element.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Share with highlights'),
    );
    expect(share?.disabled).toBe(false);
    share?.click();
    await fixture.whenStable();
    expect(open).toHaveBeenCalledWith('link-1', SOURCE.title);
  });

  it('has nothing to share without an own highlight (received ones are not shareable)', async () => {
    const { element } = await setup([
      highlightOf({ id: 'r', origin: 'received', fromName: 'Sam', note: 'Theirs' }),
    ]);
    const share = [...element.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Share with highlights'),
    );
    expect(share?.disabled).toBe(true);
  });

  it('shows a received highlight as "from Sam", read-only: no note editing, Remove works', async () => {
    const { element, loader, overlays, remove, store } = await setup([
      highlightOf({ id: 'r', origin: 'received', fromName: 'Sam', note: 'Their note' }),
    ]);
    const card = element.querySelector('ui-highlight-card');
    expect(card?.textContent).toContain('from Sam');
    expect(card?.textContent).toContain('Their note');
    expect(card?.textContent).not.toContain('Add note');
    const more = await loader.getHarness(UiButtonHarness.with({ name: 'Highlight actions' }));
    await more.click();
    const menu = await openMenu(overlays);
    const labels = await Promise.all((await menu.getItems()).map((item) => item.getText()));
    expect(labels.map((label) => label.trim())).toEqual(['Copy as quote', 'Remove highlight']);
    await menu.clickItem({ text: 'Remove highlight' });
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith('r'));
    expect(store.items()).toEqual([]);
  });

  it('says "shared with you" for a received highlight whose sender hid the name', async () => {
    const { element } = await setup([
      highlightOf({ id: 'r', origin: 'received', fromName: null, note: null }),
    ]);
    expect(element.querySelector('ui-highlight-card')?.textContent).toContain('shared with you');
  });

  it('moves focus into the panel, onto the active highlight, when a mark opened it', async () => {
    const { element, store, notebook, fixture } = await setup();
    store.setActive('a');
    notebook.show('highlights', 'panel');
    await fixture.whenStable();
    expect(document.activeElement).toBe(element.querySelector('.ui-highlight-card__quote-button'));
    expect(notebook.focusTarget()).toBeNull();
  });

  it('scrolls the article to a passage chosen in the list and marks it active', async () => {
    const { element, store, notebook, fixture } = await setup();
    element.querySelector<HTMLButtonElement>('.ui-highlight-card__quote-button')?.click();
    await fixture.whenStable();
    expect(store.activeId()).toBe('a');
    expect(notebook.scrollRequest()?.offset).toBe(ROT_AT);
  });

  it('opens the note editor from the menu and saves the note', async () => {
    const { loader, overlays, notebook, element, fixture, store } = await setup();
    const more = (
      await loader.getAllHarnesses(UiButtonHarness.with({ name: 'Highlight actions' }))
    )[0]!;
    await more.click();
    await (await openMenu(overlays)).clickItem({ text: 'Edit note' });
    expect(notebook.editingId()).toBe('a');
    await fixture.whenStable();
    expect(element.querySelector('app-note-editor textarea')).not.toBeNull();
    const field = element.querySelector<HTMLTextAreaElement>('app-note-editor textarea')!;
    field.value = 'A new note';
    field.dispatchEvent(new Event('input'));
    await (await loader.getHarness(UiButtonHarness.with({ text: 'Save' }))).click();
    expect(notebook.editingId()).toBeNull();
    await vi.waitFor(() => expect(store.items()[0]?.note).toBe('A new note'));
  });

  it('removes from the menu', async () => {
    const { loader, overlays, remove, store, show } = await setup();
    const more = (
      await loader.getAllHarnesses(UiButtonHarness.with({ name: 'Highlight actions' }))
    )[0]!;
    await more.click();
    await (await openMenu(overlays)).clickItem({ text: 'Remove highlight' });
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ title: 'Highlight removed' }));
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith('a'));
    expect(store.items().map((item) => item.id)).toEqual(['gone']);
  });
});
