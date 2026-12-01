import { MOCK_APPEARANCE_STORAGE_KEY } from '../../settings/models/mock-appearance-storage-key.const';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideRouter } from '@angular/router';
import {
  FOLDER_COLOUR,
  FOLDER_DEFAULT_COLOUR,
  FOLDER_DEFAULT_ICON,
  FOLDER_ICON,
} from '@shelfmark/contracts';
import { MOCK_ID, MOCK_NAME } from '@shelfmark/contracts/testing';
import { ToastService } from '@shelfmark/ui';
import {
  UiChoiceGridHarness,
  UiColorPickerHarness,
  UiEmojiPickerHarness,
} from '@shelfmark/ui/testing';
import axe from 'axe-core';
import { UserSettingsStore } from '../../../stores/user-settings.store';
import { FoldersStore } from '../../../stores/folders.store';
import { loadEnglish, provideTranslocoForTest } from '../../../testing/transloco-testing';
import { MockFoldersApi } from '../../links/mock/mock-folders.api';
import { MockLibraryData } from '../../links/mock/mock-library-data';
import { MockLinksApi } from '../../links/mock/mock-links.api';
import { MockTagsApi } from '../../links/mock/mock-tags.api';
import { FOLDERS_API } from '../../links/models/folders-api.const';
import { LINKS_API } from '../../links/models/links-api.const';
import { TAGS_API } from '../../links/models/tags-api.const';
import { MockUserSettingsApi } from '../../settings/mock/mock-user-settings.api';
import { USER_SETTINGS_API } from '../../settings/models/user-settings-api.const';
import { FolderActionsService } from './folder-actions.service';
import { loadFolderEmojiNames } from './folder-emoji-names.loader';

// The names chunk is a dynamic JSON import: the first load of it can eat a test's budget on a loaded
// machine. Loading it once up front (the module registry keeps it) leaves the tests the real work.
beforeAll(async () => {
  await loadFolderEmojiNames('en');
}, 30_000);

@Component({ template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class RootComponent {}

function overlayLoader() {
  return TestbedHarnessEnvironment.documentRootLoader(TestBed.createComponent(RootComponent));
}

async function setup() {
  // The mock settings API keeps its choices (own colours, own emoji) in localStorage; start clean so
  // an earlier test (or a retry) cannot leak its own emoji into this one.
  localStorage.removeItem(MOCK_APPEARANCE_STORAGE_KEY);
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      provideRouter([]),
      { provide: FOLDERS_API, useClass: MockFoldersApi },
      { provide: LINKS_API, useClass: MockLinksApi },
      { provide: TAGS_API, useClass: MockTagsApi },
      { provide: USER_SETTINGS_API, useClass: MockUserSettingsApi },
    ],
  });
  await loadEnglish();
  const store = TestBed.inject(FoldersStore);
  await store.load();
  return { store, actions: TestBed.inject(FolderActionsService) };
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.cdk-dialog-container');
}

async function until(check: () => void): Promise<void> {
  await vi.waitFor(
    () => {
      TestBed.tick();
      check();
    },
    { timeout: 3000 },
  );
}

async function opened(): Promise<HTMLElement> {
  await until(() => {
    expect(dialog()).not.toBeNull();
  });
  return dialog() as HTMLElement;
}

async function closed(): Promise<void> {
  await until(() => {
    expect(dialog()).toBeNull();
  });
}

function button(label: string): HTMLButtonElement {
  const found = [...(dialog()?.querySelectorAll('button') ?? [])].find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  if (!found) {
    throw new Error(`no button ${label}`);
  }
  return found;
}

function radio(group: string, name: string): HTMLInputElement {
  const found = dialog()?.querySelector<HTMLInputElement>(
    `[role="radiogroup"][aria-labelledby="folder-style-${group}"] input[aria-label="${name}"]`,
  );
  if (!found) {
    throw new Error(`no ${group} ${name}`);
  }
  return found;
}

function tab(name: 'Icon' | 'Emoji'): HTMLInputElement {
  const found = dialog()?.querySelector<HTMLInputElement>(
    `ui-segmented-control input[value="${name.toLowerCase()}"]`,
  );
  if (!found) {
    throw new Error(`no tab ${name}`);
  }
  return found;
}

function showEmoji(): void {
  tab('Emoji').click();
  TestBed.tick();
}

afterEach(() => {
  vi.restoreAllMocks();
  document.querySelectorAll('.cdk-overlay-container > *').forEach((node) => {
    node.remove();
  });
});

describe('FolderActionsService style', () => {
  it('shows the folder, the eight colours and the icons as named radios, current ones checked', async () => {
    const { actions, store } = await setup();
    const folder = store.entityMap()[MOCK_ID.FolderReading];

    void actions.style(folder);
    const root = await opened();

    expect(root.querySelector('h2')?.textContent).toBe('Folder settings');
    expect(root.querySelector<HTMLInputElement>('ui-input input')?.value).toBe(
      MOCK_NAME.FolderReading,
    );
    const colours = [...root.querySelectorAll('[aria-labelledby="folder-style-colour"] input')].map(
      (input) => input.getAttribute('aria-label'),
    );
    expect(colours).toEqual(['Graphite', 'Sage', 'Ocean', 'Plum', 'Clay', 'Amber', 'Rose', 'Teal']);
    expect(radio('colour', 'Graphite').checked).toBe(true);
    expect(radio('icon', 'Folder').checked).toBe(true);
    expect(root.querySelectorAll('[aria-labelledby="folder-style-icon"] input')).toHaveLength(
      Object.values(FOLDER_ICON).length,
    );
    button('Cancel').click();
    await closed();
  });

  it('saves the chosen colour and icon at once', async () => {
    const { actions, store } = await setup();

    const done = actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    radio('colour', 'Clay').click();
    radio('icon', 'Star').click();
    TestBed.tick();
    button('Save').click();
    await closed();
    await done;

    expect(store.entityMap()[MOCK_ID.FolderReading]).toMatchObject({
      colour: 'clay',
      icon: 'star',
    });
  });

  it('has a Highlight with background switch that saves through setStyle (#440)', async () => {
    const { actions, store } = await setup();
    expect(store.entityMap()[MOCK_ID.FolderReading].highlighted).toBe(false);

    const done = actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    const toggle = root.querySelector<HTMLButtonElement>(
      'button[role="switch"][aria-label="Highlight with background"]',
    );
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
    toggle?.click();
    TestBed.tick();
    expect(toggle?.getAttribute('aria-checked')).toBe('true');
    button('Save').click();
    await closed();
    await done;

    await until(() => {
      expect(store.entityMap()[MOCK_ID.FolderReading].highlighted).toBe(true);
    });
  });

  it('opens with the switch on for a highlighted folder, and Reset turns it off (#440)', async () => {
    const { actions, store } = await setup();
    await store.setStyle(MOCK_ID.FolderReading, { colour: 'rose', highlighted: true });

    const done = actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    const toggle = root.querySelector<HTMLButtonElement>('button[role="switch"]');
    expect(toggle?.getAttribute('aria-checked')).toBe('true');
    button('Reset').click();
    TestBed.tick();
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
    button('Cancel').click();
    await closed();
    await done;
    expect(store.entityMap()[MOCK_ID.FolderReading].highlighted).toBe(true);
  });

  it('renames the folder from the Name field and refuses a blank name (Shelf)', async () => {
    const { actions, store } = await setup();

    const done = actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    const name = root.querySelector<HTMLInputElement>('ui-input input') as HTMLInputElement;
    name.value = '   ';
    name.dispatchEvent(new Event('input'));
    TestBed.tick();
    button('Save').click();
    TestBed.tick();
    expect(dialog()).not.toBeNull();

    name.value = ' Weekend ';
    name.dispatchEvent(new Event('input'));
    TestBed.tick();
    button('Save').click();
    await closed();
    await done;

    await until(() => {
      expect(store.entityMap()[MOCK_ID.FolderReading].name).toBe('Weekend');
    });
  });

  it('saves a trimmed description and refuses one that is too long (#418)', async () => {
    const { actions, store } = await setup();

    const done = actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    const field = root.querySelectorAll<HTMLInputElement>('ui-input input')[1];
    if (!field) {
      throw new Error('no description field');
    }
    field.value = 'x'.repeat(141);
    field.dispatchEvent(new Event('input'));
    TestBed.tick();
    button('Save').click();
    TestBed.tick();
    expect(root.textContent).toContain('Keep it to 140 characters.');
    expect(dialog()).not.toBeNull();

    field.value = '  Weekend reads  ';
    field.dispatchEvent(new Event('input'));
    TestBed.tick();
    button('Save').click();
    await closed();
    await done;

    await until(() => {
      expect(store.entityMap()[MOCK_ID.FolderReading].description).toBe('Weekend reads');
    });
  });

  it('offers the previews of the folder links as covers and saves the chosen one (#418)', async () => {
    const { actions, store } = await setup();
    const data = TestBed.inject(MockLibraryData);
    const inFolder = data.links.filter((link) => link.folderId === MOCK_ID.FolderReading);
    data.links = data.links.map((link) =>
      link.id === inFolder[0]?.id
        ? { ...link, imageUrl: `/api/links/${link.id}/image?v=0123456789abcdef` }
        : link,
    );
    const chosen = inFolder[0];
    if (!chosen) {
      throw new Error('no link in the folder');
    }

    const done = actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    await until(() => {
      expect(root.querySelectorAll('[aria-labelledby="folder-style-cover"] input')).toHaveLength(2);
    });
    const option = root.querySelector<HTMLInputElement>(
      `[aria-labelledby="folder-style-cover"] input[aria-label="Cover from “${chosen.title}”"]`,
    );
    option?.click();
    TestBed.tick();
    button('Save').click();
    await closed();
    await done;

    await until(() => {
      expect(store.entityMap()[MOCK_ID.FolderReading]).toMatchObject({
        coverLinkId: chosen.id,
        coverUrl: `/api/links/${chosen.id}/image?v=0123456789abcdef`,
      });
    });
  });

  it('Reset goes back to the graphite folder', async () => {
    const { actions, store } = await setup();
    await store.setStyle(MOCK_ID.FolderReading, {
      colour: FOLDER_COLOUR.Rose,
      icon: 'star',
    });

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    expect(radio('colour', 'Rose').checked).toBe(true);
    button('Reset').click();
    TestBed.tick();
    button('Save').click();
    await closed();

    await until(() => {
      expect(store.entityMap()[MOCK_ID.FolderReading]).toMatchObject({
        colour: FOLDER_DEFAULT_COLOUR,
        icon: FOLDER_DEFAULT_ICON,
      });
    });
  });

  it('shows 28 common icons, a toggle opens all of them, and opens expanded for a later icon (#335)', async () => {
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    const toggle = () =>
      [...root.querySelectorAll('button')].find((candidate) =>
        /^Show (all icons|fewer)/.test(candidate.textContent?.trim() ?? ''),
      ) as HTMLButtonElement;
    const more = root.querySelector('.folder-style__more') as HTMLElement;
    const total = Object.values(FOLDER_ICON).length;

    expect(root.querySelectorAll('.folder-style__more input')).toHaveLength(total - 28);
    expect(root.querySelectorAll('[aria-labelledby="folder-style-icon"] input')).toHaveLength(
      total,
    );
    expect(toggle().textContent?.trim()).toBe(`Show all icons (${total})`);
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().getAttribute('aria-controls')).toBe(more.id);
    expect(more.classList).not.toContain('is-open');

    toggle().click();
    TestBed.tick();
    expect(toggle().textContent?.trim()).toBe('Show fewer');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(more.classList).toContain('is-open');
    button('Cancel').click();
    await closed();

    // An icon behind the toggle: the dialog opens expanded.
    await store.setStyle(MOCK_ID.FolderReading, { icon: FOLDER_ICON.Trophy });
    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const again = await opened();
    expect(again.querySelector('.folder-style__more')?.classList).toContain('is-open');
    expect(radio('icon', 'Trophy').checked).toBe(true);
    button('Cancel').click();
    await closed();
  });

  it('adds an own color from the "+" swatch, keeps it as a swatch and saves it (#335)', async () => {
    const { actions, store } = await setup();
    const settings = TestBed.inject(UserSettingsStore);

    const done = actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    // The eight built-in swatches are one line; the "+" swatch is the picker's.
    expect(root.querySelector('.ui-choice-grid--single-line')).not.toBeNull();
    (root.querySelector('.ui-color-picker__swatch') as HTMLButtonElement).click();
    await until(() => {
      expect(root.querySelector('.ui-color-picker__hex-input')).not.toBeNull();
    });
    const hex = root.querySelector('.ui-color-picker__hex-input') as HTMLInputElement;
    hex.value = '#3A7BD5';
    hex.dispatchEvent(new Event('input'));
    // Typing only previews; "Add color" is the explicit choice (#350).
    (
      root.querySelector(
        '.ui-color-picker__actions .ui-button--primary, .ui-color-picker__actions ui-button:last-child button',
      ) as HTMLButtonElement
    ).click();
    await until(() => {
      expect(settings.customColours()).toEqual(['#3a7bd5']);
      expect(root.querySelector('input[aria-label="Your color #3a7bd5"]')).not.toBeNull();
    });
    expect(
      (root.querySelector('input[aria-label="Your color #3a7bd5"]') as HTMLInputElement).checked,
    ).toBe(true);
    button('Save').click();
    await closed();
    await done;

    expect(store.entityMap()[MOCK_ID.FolderReading].colour).toBe('#3a7bd5');
  });

  it('a typed hex code only previews; "Add color" keeps and chooses it and closes the picker (#350)', async () => {
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    const picker = await overlayLoader().getHarness(
      UiColorPickerHarness.with({ label: 'Add your own color' }),
    );
    await picker.open();
    await picker.setHex('#3a7bd5');
    await picker.confirmHex();

    expect(root.querySelector('input[aria-label="Your color #3a7bd5"]')).toBeNull();
    await picker.add();
    await until(() => {
      expect(
        (root.querySelector('input[aria-label="Your color #3a7bd5"]') as HTMLInputElement | null)
          ?.checked,
      ).toBe(true);
    });
    expect(await picker.isOpen()).toBe(false);
    button('Cancel').click();
    await closed();
  });

  it('Delete on an own swatch forgets it with an Undo toast; the worn colour stays chosen (#350)', async () => {
    const { actions, store } = await setup();
    const settings = TestBed.inject(UserSettingsStore);
    await settings.load();
    await settings.addCustomColour('#3a7bd5');
    await settings.addCustomColour('#1d4f91');
    await store.setStyle(MOCK_ID.FolderReading, { colour: '#1d4f91' });
    const show = vi.spyOn(TestBed.inject(ToastService), 'show').mockReturnValue({
      dismiss: vi.fn(),
      closed: new Promise(() => undefined),
    } as unknown as ReturnType<ToastService['show']>);

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    const own = await overlayLoader().getHarness(
      UiChoiceGridHarness.with({ label: 'Your own colors' }),
    );
    const [first] = await own.getChoices({ label: 'Your color #3a7bd5' });
    await first.removeWithKeyboard();

    await until(() => {
      expect(settings.customColours()).toEqual(['#1d4f91']);
      expect(show).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Color removed',
          action: expect.objectContaining({ label: 'Undo' }),
        }),
      );
    });
    expect(await own.getLabels()).toEqual(['Your color #1d4f91']);
    expect(await (await own.getSelected())?.getLabel()).toBe('Your color #1d4f91');
    button('Cancel').click();
    await closed();
  });

  it('gives the colours one radio name and every icon, shown or behind the toggle, another', async () => {
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    const names = (group: string) =>
      new Set(
        [...root.querySelectorAll(`[aria-labelledby="folder-style-${group}"] input`)].map((input) =>
          input.getAttribute('name'),
        ),
      );

    // One name per group: the browser's arrow keys run through all of its radios.
    expect(names('colour').size).toBe(1);
    expect([...names('icon')]).toEqual(['folder-style-icon']);
    button('Cancel').click();
    await closed();
  });

  it('takes exactly one emoji as the icon and refuses anything else (#335)', async () => {
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    showEmoji();
    const field = root.querySelector('.folder-style__emoji input') as HTMLInputElement;

    field.value = 'pizza';
    field.dispatchEvent(new Event('input'));
    button('Save').click();
    await until(() => {
      expect(root.textContent).toContain('Enter exactly one emoji');
    });
    expect(dialog()).not.toBeNull();

    field.value = '🍕';
    field.dispatchEvent(new Event('input'));
    TestBed.tick();
    expect(root.querySelector('.ui-folder-icon__emoji')?.textContent).toBe('🍕');
    button('Save').click();
    await closed();

    expect(store.entityMap()[MOCK_ID.FolderReading].icon).toBe('🍕');
  });

  it('picks an emoji in the picker and lists it under Recent on the next open (#363)', async () => {
    const { actions, store } = await setup();
    const settings = TestBed.inject(UserSettingsStore);
    await settings.load();
    const seededAt = store.entityMap()[MOCK_ID.FolderReading].updatedAt;

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    showEmoji();
    const picker = await overlayLoader().getHarness(UiEmojiPickerHarness.with({ label: 'Emoji' }));
    expect(await picker.getPlaceholder()).toBe('Choose an emoji');
    await picker.open();
    await until(() => {
      expect(document.querySelector('[role="tab"]')).not.toBeNull();
    });
    expect((await picker.getCategories()).slice(0, 3)).toEqual(['Food', 'Travel', 'Work']);
    await picker.search('pizza');
    await picker.choose('pizza');
    expect(await picker.getValue()).toBe('🍕');
    button('Save').click();
    await closed();
    // The save is optimistic: its answer replaces the folder a moment later (`updatedAt` moves).
    await until(() => {
      expect(store.entityMap()[MOCK_ID.FolderReading]).toMatchObject({
        icon: '🍕',
        updatedAt: expect.not.stringMatching(seededAt),
      });
    });
    expect(settings.customEmoji()).toEqual([]);

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    const again = await overlayLoader().getHarness(UiEmojiPickerHarness.with({ label: 'Emoji' }));
    await again.open();
    expect(await again.getSections()).toEqual(['Recent', 'Food']);
    await again.close();
    button('Cancel').click();
    await closed();
  });

  it('keeps a pasted emoji the collection lacks under Yours, not removable while a folder wears it (#363)', async () => {
    const { actions, store } = await setup();
    const settings = TestBed.inject(UserSettingsStore);
    await settings.load();
    const seededAt = store.entityMap()[MOCK_ID.FolderReading].updatedAt;

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    showEmoji();
    const picker = await overlayLoader().getHarness(UiEmojiPickerHarness.with({ label: 'Emoji' }));
    await picker.setValue('🦩');
    button('Save').click();
    await closed();
    // The dialog closes at once; the folder and the own list answer a moment later.
    await until(() => {
      expect(settings.customEmoji()).toEqual(['🦩']);
      expect(store.entityMap()[MOCK_ID.FolderReading]).toMatchObject({
        icon: '🦩',
        updatedAt: expect.not.stringMatching(seededAt),
      });
    });

    // Worn by the folder: shown under Yours, but not removable.
    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    const third = await overlayLoader().getHarness(UiEmojiPickerHarness.with({ label: 'Emoji' }));
    await third.open();
    expect(await third.getEmojiNames('Yours')).toEqual(['🦩']);
    expect(await third.getRemovableNames()).toEqual([]);
    await third.close();
    button('Cancel').click();
    await closed();
  });

  it('opens on the Icon tab and shows only the icon grid (#376)', async () => {
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();

    expect(tab('Icon').checked).toBe(true);
    expect(root.querySelector('.folder-style__emoji')).toBeNull();
    expect(root.querySelector('[role="region"]')?.getAttribute('aria-label')).toBe('Icon');
    button('Cancel').click();
    await closed();
  });

  it('opens on the Emoji tab for an emoji folder, and the Icon tab keeps its icon (#376)', async () => {
    const { actions, store } = await setup();
    await store.setStyle(MOCK_ID.FolderReading, { colour: FOLDER_COLOUR.Graphite, icon: '🍕' });

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();

    expect(tab('Emoji').checked).toBe(true);
    expect(root.querySelector('.folder-style__emoji input')).not.toBeNull();
    expect(root.querySelector('.folder-style__more')).toBeNull();
    expect(root.querySelector('.ui-folder-icon__emoji')?.textContent).toBe('🍕');
    tab('Icon').click();
    TestBed.tick();
    expect(root.querySelector('.ui-folder-icon__emoji')).toBeNull();
    button('Cancel').click();
    await closed();
  });

  it('keeps both choices when switching tabs and saves the active tab (#376)', async () => {
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    radio('icon', 'Star').click();
    showEmoji();
    const field = root.querySelector('.folder-style__emoji input') as HTMLInputElement;
    field.value = '🍕';
    field.dispatchEvent(new Event('input'));
    TestBed.tick();
    expect(root.querySelector('.ui-folder-icon__emoji')?.textContent).toBe('🍕');

    // Back to Icon: the preview shows the icon, which is still checked.
    tab('Icon').click();
    TestBed.tick();
    expect(radio('icon', 'Star').checked).toBe(true);
    expect(root.querySelector('.ui-folder-icon__emoji')).toBeNull();

    // And forth: the emoji is still in the field.
    showEmoji();
    expect((root.querySelector('.folder-style__emoji input') as HTMLInputElement).value).toBe('🍕');

    // Save from Icon gives the icon, even with an emoji chosen.
    tab('Icon').click();
    TestBed.tick();
    button('Save').click();
    await closed();
    expect(store.entityMap()[MOCK_ID.FolderReading].icon).toBe('star');
  });

  it('falls back to the icon when the Emoji tab holds no emoji (#376)', async () => {
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    radio('icon', 'Star').click();
    showEmoji();
    button('Save').click();
    await closed();

    expect(store.entityMap()[MOCK_ID.FolderReading].icon).toBe('star');
  });

  it('Reset goes back to the Icon tab (#376)', async () => {
    const { actions, store } = await setup();
    await store.setStyle(MOCK_ID.FolderReading, { colour: FOLDER_COLOUR.Rose, icon: '🍕' });

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    expect(tab('Emoji').checked).toBe(true);
    button('Reset').click();
    TestBed.tick();
    expect(tab('Icon').checked).toBe(true);
    expect(radio('icon', 'Folder').checked).toBe(true);
    button('Cancel').click();
    await closed();
  });

  it('changes nothing on Cancel', async () => {
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    await opened();
    radio('colour', 'Teal').click();
    button('Cancel').click();
    await closed();

    expect(store.entityMap()[MOCK_ID.FolderReading].colour).toBe(FOLDER_DEFAULT_COLOUR);
  });

  it('has no axe violations', async () => {
    // jsdom has no canvas: axe's icon-ligature check asks for a 2D context and jsdom logs "Not
    // implemented" for it. Answering "no context" is what axe expects there and keeps the log clean.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { actions, store } = await setup();

    void actions.style(store.entityMap()[MOCK_ID.FolderReading]);
    const root = await opened();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });

    expect(result.violations.map((violation) => violation.id)).toEqual([]);
    button('Cancel').click();
    await closed();
  });
});
