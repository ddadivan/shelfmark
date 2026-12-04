import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import {
  LINK_KIND,
  linkLimitMessage,
  type CreateLinksBatchRequest,
  type CreateLinksBatchResponse,
  type LinkPreviewResponse,
  type LinkResponse,
  type RuleResponse,
  LIBRARY_SETTINGS_DEFAULT,
} from '@shelfmark/contracts';
import { MOCK_APPEARANCE_DEFAULTS, MOCK_ID, MOCK_LINKS } from '@shelfmark/contracts/testing';
import { ToastService, TOAST_KIND } from '@shelfmark/ui';
import { of, throwError, type Observable } from 'rxjs';
import { axeViolations } from '../../../../../testing/axe';
import { APP_LANG } from '../../../../core/i18n/models/app-lang.const';
import { AppTranslocoLoader } from '../../../../core/i18n/app-transloco.loader';
import { translocoConfig } from '../../../../core/i18n/transloco.config';
import { AddLinkDialogService } from '../../services/add-link-dialog.service';
import { ADD_LINK_ACTION } from '../../models/add-link-action.const';
import type { AddLinkData } from '../../models/add-link-data.interface';
import { FOLDERS_API } from '../../models/folders-api.const';
import type { LinksApi } from '../../models/links-api.interface';
import { LINKS_API } from '../../models/links-api.const';
import { TAGS_API } from '../../models/tags-api.const';
import { MockFoldersApi } from '../../mock/mock-folders.api';
import { MOCK_FOLDER_NAME } from '../../models/mock-folder-name.const';
import { FoldersStore } from '../../../../stores/folders.store';
import { MockTagsApi } from '../../mock/mock-tags.api';
import { RULES_API } from '../../../rules/models/rules-api.const';
import { USER_SETTINGS_API } from '../../../settings/models/user-settings-api.const';
import { UserSettingsStore } from '../../../../stores/user-settings.store';

const SAVED_URL = 'https://youtube.com/watch?v=ng22-signal-forms';
const PASTE = [
  'youtube.com/watch?v=signals-deep-dive',
  'https://angular.dev/guide/forms/signals',
  'dev.to/ngrx/signalstore-testing',
  SAVED_URL,
  'remember to check the RFC',
].join('\n');

function preview(url: string): LinkPreviewResponse {
  const host = new URL(url).hostname;
  return {
    preview: {
      kind: LINK_KIND.Other,
      url,
      title: `Page on ${host}`,
      description: null,
      imageUrl: `https://${host}/og.png`,
      faviconUrl: null,
    },
    duplicate:
      url === SAVED_URL
        ? { id: MOCK_LINKS[0].id, title: 'Saved', folderId: null, folderName: null }
        : null,
    fetched: true,
  };
}

interface FakeApi extends Pick<LinksApi, 'preview' | 'createBatch'> {
  preview: ReturnType<typeof vi.fn<LinksApi['preview']>>;
  createBatch: ReturnType<typeof vi.fn<LinksApi['createBatch']>>;
}

function saved(request: CreateLinksBatchRequest): CreateLinksBatchResponse {
  return {
    links: request.items.map((item, index): LinkResponse => ({
      ...MOCK_LINKS[0],
      id: `new-${index}`,
      url: item.url,
      title: item.title ?? item.url,
      folderId: request.folderId ?? null,
      tags: request.tags ?? [],
    })),
    errors: [],
  };
}

function fakeApi(previewOf: (url: string) => Observable<LinkPreviewResponse>): FakeApi {
  return {
    preview: vi.fn<LinksApi['preview']>(previewOf),
    createBatch: vi.fn<LinksApi['createBatch']>((request) => of(saved(request))),
  };
}

async function setup(
  api: FakeApi,
  data: AddLinkData = { text: PASTE },
  rules?: RuleResponse[],
  newLinksFolderId?: string,
) {
  const settings = {
    trashRetentionDays: 30,
    folderColours: true,
    pauseHistory: false,
    customColours: [],
    customEmoji: [],
    ...MOCK_APPEARANCE_DEFAULTS,
    ...LIBRARY_SETTINGS_DEFAULT,
    newLinksFolderId: newLinksFolderId ?? null,
  };
  TestBed.configureTestingModule({
    providers: [
      provideTransloco({ config: translocoConfig, loader: AppTranslocoLoader }),
      { provide: LINKS_API, useValue: api },
      { provide: FOLDERS_API, useClass: MockFoldersApi },
      { provide: TAGS_API, useClass: MockTagsApi },
      ...(rules ? [{ provide: RULES_API, useValue: { list: () => of({ items: rules }) } }] : []),
      ...(newLinksFolderId
        ? [
            {
              provide: USER_SETTINGS_API,
              useValue: {
                get: () => of(settings),
                update: () => of(settings),
              },
            },
          ]
        : []),
    ],
  });
  if (newLinksFolderId) {
    await TestBed.inject(UserSettingsStore).load();
  }
  await new Promise<void>((resolve) => {
    TestBed.inject(TranslocoService)
      .load(APP_LANG.En)
      .subscribe(() => {
        resolve();
      });
  });
  const result = TestBed.inject(AddLinkDialogService).open(data);
  await until(() => {
    expect(document.querySelector('.cdk-dialog-container')).not.toBeNull();
  });
  return { result };
}

function dialog(): HTMLElement {
  const element = document.querySelector<HTMLElement>('.cdk-dialog-container');
  if (!element) {
    throw new Error('no dialog open');
  }
  return element;
}

function heading(): string {
  return dialog().querySelector('h2')?.textContent?.trim() ?? '';
}

function rows(): HTMLElement[] {
  return [...dialog().querySelectorAll<HTMLElement>('.paste-many__row')];
}

function checkbox(label: string): HTMLInputElement {
  const found = [...dialog().querySelectorAll('ui-checkbox')].find(
    (box) => box.querySelector('.ui-checkbox__text')?.textContent?.trim() === label,
  );
  const input = found?.querySelector<HTMLInputElement>('input');
  if (!input) {
    throw new Error(`no checkbox ${label}`);
  }
  return input;
}

function button(label: string): HTMLButtonElement {
  const found = [...dialog().querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label,
  );
  if (!found) {
    throw new Error(`no button ${label}`);
  }
  return found;
}

function click(input: HTMLInputElement): void {
  input.click();
  TestBed.tick();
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

/** A paste event with `text`, the way a browser fires it on the focused field. */
function pasteInto(target: HTMLElement, text: string): Event {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: { getData: (type: string) => (type === 'text/plain' ? text : '') },
  });
  target.dispatchEvent(event);
  TestBed.tick();
  return event;
}

// Another spec of the worker may leave a theme or language in the browser storage; with one there,
// the settings store saves it through the faked account (`update`) before it applies the settings.
beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  document.querySelectorAll('.cdk-overlay-container').forEach((el) => {
    el.replaceChildren();
  });
});

describe('PasteManyListComponent', () => {
  it('lists the pasted links checked, the saved one unchecked with a badge, and counts the text line', async () => {
    const api = fakeApi((url) => of(preview(url)));
    await setup(api);

    await until(() => {
      expect(heading()).toBe('Add 3 links');
    });
    expect(dialog().textContent).toContain('Found 4 links in what you pasted.');
    expect(dialog().textContent).toContain('1 is already on your shelf.');
    expect(dialog().textContent).toContain('3 of 4 selected');
    expect(rows()).toHaveLength(4);
    expect(checkbox('Page on angular.dev').checked).toBe(true);
    const savedRow = rows()[3];
    expect(savedRow.querySelector('ui-badge')?.textContent?.trim()).toBe('Already saved');
    expect(savedRow.querySelector<HTMLInputElement>('input')?.checked).toBe(false);
    // The text line is not a row of the link list: a warning under it shows the line at once.
    const warning = dialog().querySelector<HTMLElement>('ui-notice.paste-many__skipped');
    expect(warning?.getAttribute('role')).toBe('status');
    expect(warning?.classList).toContain('ui-notice--warning');
    expect(warning?.textContent).toContain('1 line of text has no link and is not saved.');
    expect(warning?.textContent).toContain('Check them if a link is missing.');
    expect(warning?.textContent).toContain('“remember to check the RFC”');
    expect(warning?.querySelector('button')).toBeNull();
    expect(button('Save 3 links')).toBeTruthy();
    expect(dialog().textContent).toContain('Titles and previews keep loading after you save.');
  });

  it('opens the text lines past the first three on "Show all"', async () => {
    const api = fakeApi((url) => of(preview(url)));
    const text = Array.from({ length: 105 }, (_, index) => `note number ${index + 1}`);
    await setup(api, {
      text: ['https://angular.dev/a', 'https://angular.dev/b', ...text].join('\n'),
    });

    await until(() => {
      expect(heading()).toBe('Add 2 links');
    });
    const warning = dialog().querySelector<HTMLElement>('ui-notice.paste-many__skipped');
    expect(warning?.textContent).toContain('105 lines of text have no links and are not saved.');
    const first = warning?.querySelector(
      '.paste-many__skipped-list:not(.paste-many__skipped-scroll)',
    );
    expect(first?.querySelectorAll('li')).toHaveLength(3);
    const show = button('Show all 105');
    expect(show.getAttribute('aria-expanded')).toBe('false');
    const rest = document.getElementById(show.getAttribute('aria-controls') ?? '');
    expect(rest?.classList).toContain('paste-many__skipped-scroll');
    expect(rest?.querySelectorAll('li')).toHaveLength(98);
    expect(rest?.textContent).toContain('…and 5 more lines');
    expect(rest?.parentElement?.classList).not.toContain('is-open');
    show.click();
    TestBed.tick();
    await until(() => {
      expect(rest?.parentElement?.classList).toContain('is-open');
    });
    const fewer = button('Show fewer');
    expect(fewer.getAttribute('aria-expanded')).toBe('true');
    fewer.click();
    TestBed.tick();
    await until(() => {
      expect(rest?.parentElement?.classList).not.toContain('is-open');
    });
  });

  it.each([
    [3, null],
    [4, 'Show all 4'],
  ])('with %i text lines shows the toggle %s', async (count, label) => {
    const api = fakeApi((url) => of(preview(url)));
    const text = Array.from({ length: count }, (_, index) => `note number ${index + 1}`);
    await setup(api, {
      text: ['https://angular.dev/a', 'https://angular.dev/b', ...text].join('\n'),
    });

    await until(() => {
      expect(heading()).toBe('Add 2 links');
    });
    const warning = dialog().querySelector<HTMLElement>('ui-notice.paste-many__skipped');
    expect(warning?.querySelector('button')?.textContent?.trim() ?? null).toBe(label);
  });

  it('loads the previews through the preview endpoint, one per link', async () => {
    const api = fakeApi((url) => of(preview(url)));
    await setup(api);

    await until(() => {
      expect(api.preview).toHaveBeenCalledTimes(4);
    });
    expect(api.preview).toHaveBeenCalledWith('https://youtube.com/watch?v=signals-deep-dive');
    expect(api.preview).toHaveBeenCalledWith('https://dev.to/ngrx/signalstore-testing');
  });

  it('shows the address while a preview loads and keeps it when the preview fails', async () => {
    const api = fakeApi((url) =>
      url.includes('dev.to') ? throwError(() => new Error('down')) : of(preview(url)),
    );
    await setup(api);

    await until(() => {
      expect(checkbox('dev.to/ngrx/signalstore-testing')).toBeTruthy();
      expect(checkbox('Page on angular.dev')).toBeTruthy();
    });
  });

  it('puts focus on "Select all" when the list opens', async () => {
    await setup(fakeApi((url) => of(preview(url))));

    await until(() => {
      expect(document.activeElement).toBe(checkbox('Select all'));
    });
  });

  it('turns the dialog into the list when several links are pasted into the Link field', async () => {
    await setup(
      fakeApi((url) => of(preview(url))),
      {},
    );
    const field = dialog().querySelector<HTMLInputElement>('input[type="url"]');
    if (!field) {
      throw new Error('no link field');
    }

    const event = pasteInto(field, 'see https://a.example/1 and https://b.example/2');

    expect(event.defaultPrevented).toBe(true);
    await until(() => {
      expect(heading()).toBe('Add 2 links');
    });
  });

  it('leaves a single pasted link to the Link field', async () => {
    await setup(
      fakeApi((url) => of(preview(url))),
      {},
    );
    const field = dialog().querySelector<HTMLInputElement>('input[type="url"]');
    if (!field) {
      throw new Error('no link field');
    }

    const event = pasteInto(field, 'https://a.example/1');

    expect(event.defaultPrevented).toBe(false);
    expect(heading()).toBe('Add link');
  });

  it('fills the address when the handed-over text holds one link', async () => {
    await setup(
      fakeApi((url) => of(preview(url))),
      { text: 'look: example.org/post' },
    );

    await until(() => {
      expect(dialog().querySelector<HTMLInputElement>('input[type="url"]')?.value).toBe(
        'https://example.org/post',
      );
    });
    expect(heading()).toBe('Add link');
  });

  it('unchecks and checks rows; "Select all" follows', async () => {
    await setup(fakeApi((url) => of(preview(url))));
    await until(() => {
      expect(heading()).toBe('Add 3 links');
    });

    click(checkbox('Page on angular.dev'));
    expect(heading()).toBe('Add 2 links');
    expect(checkbox('Select all').indeterminate).toBe(true);

    click(checkbox('Select all'));
    expect(heading()).toBe('Add 4 links');
    expect(dialog().textContent).toContain('4 of 4 selected');

    click(checkbox('Select all'));
    expect(heading()).toBe('Add links');
    expect(button('Save links').disabled).toBe(true);
  });

  it('removes a row and moves focus to the next one', async () => {
    await setup(fakeApi((url) => of(preview(url))));
    await until(() => {
      expect(heading()).toBe('Add 3 links');
    });

    button('Remove Page on angular.dev').click();

    await until(() => {
      expect(rows()).toHaveLength(3);
      expect(document.activeElement).toBe(checkbox('Page on dev.to'));
    });
    expect(heading()).toBe('Add 2 links');
    expect(dialog().textContent).not.toContain('Page on angular.dev');
  });

  it('saves the checked links in one batch with folder, tags, preview hints and a key each', async () => {
    const api = fakeApi((url) => of(preview(url)));
    const { result } = await setup(api, {
      text: PASTE,
      folderId: MOCK_ID.FolderAngular,
    });
    await until(() => {
      expect(heading()).toBe('Add 3 links');
    });

    button('Save 3 links').click();

    const outcome = await result;
    expect(api.createBatch).toHaveBeenCalledTimes(1);
    const request = api.createBatch.mock.calls[0][0];
    expect(request.folderId).toBe(MOCK_ID.FolderAngular);
    expect(request.items.map((item) => item.url)).toEqual([
      'https://youtube.com/watch?v=signals-deep-dive',
      'https://angular.dev/guide/forms/signals',
      'https://dev.to/ngrx/signalstore-testing',
    ]);
    expect(request.items[1]).toMatchObject({
      title: 'Page on angular.dev',
      imageUrl: 'https://angular.dev/og.png',
    });
    expect(new Set(request.items.map((item) => item.idempotencyKey)).size).toBe(3);
    expect(outcome).toMatchObject({
      action: ADD_LINK_ACTION.SavedMany,
      folderId: MOCK_ID.FolderAngular,
    });
    expect(outcome?.action === ADD_LINK_ACTION.SavedMany && outcome.links).toHaveLength(3);
  });

  describe('new folder from the folder field', () => {
    /** Names a folder the way a user does: the "New folder" button, the name, the Create row. */
    async function nameFolder(name: string): Promise<void> {
      (dialog().querySelector('.ui-select__new-button button') as HTMLButtonElement).click();
      await until(() => {
        expect(document.querySelector('.ui-select__search-input')).not.toBeNull();
      });
      const field = document.querySelector('.ui-select__search-input') as HTMLInputElement;
      field.value = name;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await until(() => {
        expect(document.querySelector('.ui-select__option--create')).not.toBeNull();
      });
      (document.querySelector('.ui-select__option--create') as HTMLElement).click();
      await until(() => {
        expect(dialog().querySelector('.ui-select__badge')?.textContent?.trim()).toBe('New');
      });
    }

    async function opened() {
      const api = fakeApi((url) => of(preview(url)));
      const { result } = await setup(api);
      await until(() => {
        expect(heading()).toBe('Add 3 links');
      });
      const foldersApi = TestBed.inject(FOLDERS_API);
      const create = vi.spyOn(foldersApi, 'create');
      const toast = vi.spyOn(TestBed.inject(ToastService), 'show');
      return { api, result, create, toast };
    }

    it('chooses the pending folder with a "New" badge and creates nothing before Save', async () => {
      const { create } = await opened();
      await nameFolder('Recipes');
      expect(dialog().querySelector('.ui-select__value')?.textContent?.trim()).toBe('Recipes');
      expect(create).not.toHaveBeenCalled();
    });

    it('creates the folder once on Save and sends its id with the batch', async () => {
      const { api, result, create } = await opened();
      await nameFolder('Recipes');
      button('Save 3 links').click();
      const outcome = await result;
      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith({ name: 'Recipes' });
      const created = TestBed.inject(FoldersStore)
        .entities()
        .find((folder) => folder.name === 'Recipes');
      expect(created).toBeDefined();
      expect(api.createBatch.mock.calls[0][0].folderId).toBe(created?.id);
      expect(outcome).toMatchObject({ action: ADD_LINK_ACTION.SavedMany, folderId: created?.id });
    });

    it('does not create the folder again when a failed save is retried', async () => {
      const { api, result, create } = await opened();
      api.createBatch.mockReturnValueOnce(throwError(() => new Error('offline')));
      await nameFolder('Recipes');
      button('Save 3 links').click();
      await until(() => {
        expect(dialog().textContent).toContain("Couldn't save the link. Try again.");
      });
      button('Save 3 links').click();
      await result;
      expect(create).toHaveBeenCalledTimes(1);
      expect(api.createBatch).toHaveBeenCalledTimes(2);
      const [first, second] = api.createBatch.mock.calls.map(([request]) => request.folderId);
      expect(second).toBe(first);
      expect(second).not.toBeNull();
    });

    it('saves to Unsorted and warns when the folder cannot be created', async () => {
      const { api, result, toast } = await opened();
      await nameFolder(MOCK_FOLDER_NAME.CreateFails);
      button('Save 3 links').click();
      await result;
      expect(api.createBatch.mock.calls[0][0].folderId).toBeUndefined();
      expect(toast).toHaveBeenCalledWith({
        kind: TOAST_KIND.Warn,
        title: `Couldn’t create the folder “${MOCK_FOLDER_NAME.CreateFails}”`,
        detail: 'The links are saved without a folder.',
      });
    });
  });

  describe('domain rules (#398)', () => {
    const RULE: RuleResponse = {
      id: 'rule-1',
      domain: 'angular.dev',
      folderId: MOCK_ID.FolderAngular,
      folderAvailable: true,
      tags: ['docs'],
      createdAt: '2026-11-01T00:00:00.000Z',
    };
    const CHIP = 'Rule: angular.dev → Angular, #docs';

    function folderSelectText(): string {
      return dialog().querySelector('ui-select')?.textContent ?? '';
    }
    async function saveAll(result: Promise<unknown>): Promise<CreateLinksBatchRequest> {
      button('Save 3 links').click();
      await result;
      return api.createBatch.mock.calls[0][0];
    }
    let api: FakeApi;
    beforeEach(() => {
      api = fakeApi((url) => of(preview(url)));
    });

    it('shows the rule on its line and sends its folder and tags for that link only', async () => {
      const { result } = await setup(api, { text: PASTE }, [RULE], MOCK_ID.FolderReading);
      await until(() => expect(dialog().textContent).toContain(CHIP));
      // The "New links go to" folder shows once the folders have loaded; saving earlier (a slow CI
      // runner) sent no batch folder.
      await until(() => expect(folderSelectText()).toContain('Reading'));
      const request = await saveAll(result);
      expect(request.applyRules).toBe(false);
      // "New links go to" stays the folder for all; the rule's folder wins on its line.
      expect(request.folderId).toBe(MOCK_ID.FolderReading);
      expect(request.items[1]).toMatchObject({ folderId: MOCK_ID.FolderAngular, tags: ['docs'] });
      expect(request.items[0]?.folderId).toBeUndefined();
      expect(request.items[0]?.tags).toBeUndefined();
    });

    it('keeps a folder chosen for the batch and adds only the tags', async () => {
      const { result } = await setup(api, { text: PASTE, folderId: MOCK_ID.FolderReading }, [RULE]);
      await until(() => expect(dialog().textContent).toContain('Rule: angular.dev → #docs'));
      const request = await saveAll(result);
      expect(request.items[1]?.folderId).toBeUndefined();
      expect(request.items[1]?.tags).toEqual(['docs']);
    });

    it('drops the rule of one line, or of the whole batch', async () => {
      const { result } = await setup(api, { text: PASTE }, [RULE]);
      await until(() => expect(dialog().textContent).toContain(CHIP));
      button("Don't apply the rule for angular.dev").click();
      await until(() => expect(dialog().textContent).not.toContain(CHIP));
      const request = await saveAll(result);
      expect(request.applyRules).toBe(false);
      expect(request.items[1]?.folderId).toBeUndefined();
      expect(request.items[1]?.tags).toBeUndefined();
    });

    it('"Apply domain rules" off sends no rule fields', async () => {
      const { result } = await setup(api, { text: PASTE }, [RULE]);
      await until(() => expect(dialog().textContent).toContain(CHIP));
      checkbox('Apply domain rules').click();
      await until(() => expect(dialog().textContent).not.toContain(CHIP));
      const request = await saveAll(result);
      expect(request.items.every((item) => item.folderId === undefined)).toBe(true);
    });
  });

  it('cuts a long preview title to the API limit without splitting an emoji', async () => {
    const long = `${'a'.repeat(299)}😀 and more`;
    const api = fakeApi((url) => {
      const response = preview(url);
      return of({ ...response, preview: { ...response.preview, title: long } });
    });
    const { result } = await setup(api, { text: 'https://a.example/1\nhttps://b.example/2' });
    await until(() => {
      expect(api.preview).toHaveBeenCalledTimes(2);
      expect(heading()).toBe('Add 2 links');
    });

    button('Save 2 links').click();
    await result;

    expect(api.createBatch.mock.calls[0][0].items[0].title).toBe('a'.repeat(299));
  });

  it('sends a link without a loaded preview with its URL only', async () => {
    const api = fakeApi((url) =>
      url.includes('dev.to') ? throwError(() => new Error('down')) : of(preview(url)),
    );
    const { result } = await setup(api);
    await until(() => {
      expect(checkbox('dev.to/ngrx/signalstore-testing')).toBeTruthy();
      expect(heading()).toBe('Add 3 links');
    });

    button('Save 3 links').click();
    await result;

    const item = api.createBatch.mock.calls[0][0].items[2];
    expect(item).toEqual({
      url: 'https://dev.to/ngrx/signalstore-testing',
      idempotencyKey: expect.any(String),
    });
  });

  it('keeps the list open on a failure and retries with the same keys', async () => {
    const api = fakeApi((url) => of(preview(url)));
    api.createBatch.mockReturnValueOnce(throwError(() => new Error('offline')));
    const { result } = await setup(api);
    await until(() => {
      expect(heading()).toBe('Add 3 links');
    });

    button('Save 3 links').click();
    await until(() => {
      expect(dialog().textContent).toContain("Couldn't save the link. Try again.");
    });
    button('Save 3 links').click();
    await result;

    const [first, second] = api.createBatch.mock.calls.map(([request]) =>
      request.items.map((item) => item.idempotencyKey),
    );
    expect(second).toEqual(first);
  });

  it('says how many links still fit when the batch is over the limit', async () => {
    const api = fakeApi((url) => of(preview(url)));
    api.createBatch.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              statusCode: 409,
              error: 'Conflict',
              message: linkLimitMessage(2),
              requestId: 'r',
            },
          }),
      ),
    );
    await setup(api);
    await until(() => {
      expect(heading()).toBe('Add 3 links');
    });

    button('Save 3 links').click();

    await until(() => {
      expect(dialog().textContent).toContain(
        'Only 2 more links fit your shelf. Uncheck some and try again.',
      );
    });
  });

  it('notes the links past the limit and points to Import', async () => {
    const text = Array.from({ length: 105 }, (_, index) => `https://example.org/${index}`).join(
      '\n',
    );
    const api = fakeApi((url) => of(preview(url)));
    await setup(api, { text });

    await until(() => {
      expect(heading()).toBe('Add 100 links');
    });
    expect(dialog().textContent).toContain(
      '5 more links were left out: up to 100 links at a time. A bookmarks file goes to Import in Account › Your data.',
    );
  });

  it('Cancel closes without saving', async () => {
    const api = fakeApi((url) => of(preview(url)));
    const { result } = await setup(api);

    button('Cancel').click();

    expect(await result).toBeUndefined();
    expect(api.createBatch).not.toHaveBeenCalled();
  });

  it('has no axe violations', async () => {
    await setup(fakeApi((url) => of(preview(url))));
    await until(() => {
      expect(heading()).toBe('Add 3 links');
    });

    expect(await axeViolations(dialog())).toEqual([]);
  });
});
