import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
  Highlight,
  LinkDigest,
  LinkShareResponse,
  UpdateLinkShareRequest,
} from '@shelfmark/contracts';
import { DIGEST_KIND, DIGEST_SOURCE } from '@shelfmark/contracts';
import { DialogService, ToastService } from '@shelfmark/ui';
import { Subject, of, throwError, type Observable } from 'rxjs';
import { axeViolations } from '../../../../../../testing/axe';
import { highlightOf } from '../../../../../../testing/highlights-fixture';
import { mockHttpError } from '../../../../../core/api/mock-http-error';
import { AuthStore } from '../../../../../core/auth/auth.store';
import { loadEnglish, provideTranslocoForTest } from '../../../../../testing/transloco-testing';
import { PUBLIC_COLLECTION_ORIGIN } from '../../../../sharing/models/public-collection-origin.const';
import { DIGEST_API } from '../../../digest/models/digest-api.const';
import type { DigestApi } from '../../../digest/models/digest-api.interface';
import { HIGHLIGHTS_API } from '../../../highlights/models/highlights-api.const';
import { LINK_SHARE_API } from '../../models/link-share-api.const';
import { LINK_SHARE_OFF } from '../../models/link-share-off.const';
import type { ShareHighlightsDialogData } from '../../models/share-highlights-dialog-data.interface';
import { LinkShareStore } from '../../services/link-share.store';
import { ShareHighlightsDialogComponent } from './share-highlights-dialog.component';

const TOKEN = 'tokentokentokentokento';
const OWN: Highlight[] = [
  highlightOf({ id: 'a', text: 'The address still works', note: 'My note on a', startOffset: 0 }),
  highlightOf({ id: 'b', text: 'Keep a copy of the text', note: null, startOffset: 40 }),
  highlightOf({ id: 'c', text: 'Researchers call this link rot', note: null, startOffset: 90 }),
];
const RECEIVED = highlightOf({
  id: 'r',
  text: 'From somebody else',
  origin: 'received',
  fromName: 'Ada',
});
const DIGEST: LinkDigest = {
  kind: DIGEST_KIND.KeyPoints,
  goal: '',
  points: ['One point'],
  quoteIds: [],
  source: DIGEST_SOURCE.User,
  updatedAt: '2026-12-01T10:00:00.000Z',
};

interface Options {
  share?: LinkShareResponse;
  highlights?: Highlight[];
  digest?: LinkDigest | null;
  user?: { name: string; isDemo: boolean };
  put?: (request: UpdateLinkShareRequest) => Observable<LinkShareResponse>;
  stop?: () => Observable<void>;
  list?: () => Observable<{ items: Highlight[] }>;
}

function shareOf(request: UpdateLinkShareRequest): LinkShareResponse {
  return {
    enabled: true,
    token: TOKEN,
    path: `/s/${TOKEN}`,
    ...request,
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

async function open(options: Options = {}) {
  const sent: UpdateLinkShareRequest[] = [];
  const stop = vi.fn(options.stop ?? (() => of(undefined)));
  const show = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      { provide: PUBLIC_COLLECTION_ORIGIN, useValue: 'https://shelfmark.test' },
      { provide: ToastService, useValue: { show } },
      {
        provide: AuthStore,
        useValue: { user: signal(options.user ?? { name: 'Sam Rivers', isDemo: false }) },
      },
      {
        provide: HIGHLIGHTS_API,
        useValue: {
          list: options.list ?? (() => of({ items: [...(options.highlights ?? OWN), RECEIVED] })),
        },
      },
      {
        provide: DIGEST_API,
        useValue: { get: () => of(options.digest ?? null) } satisfies Partial<DigestApi>,
      },
      {
        provide: LINK_SHARE_API,
        useValue: {
          get: () => of(options.share ?? LINK_SHARE_OFF),
          put: (_id: string, request: UpdateLinkShareRequest) => {
            sent.push(request);
            return options.put ? options.put(request) : of(shareOf(request));
          },
          stop,
        },
      },
    ],
  });
  await loadEnglish();
  const ref = TestBed.inject(DialogService).open<
    ShareHighlightsDialogComponent,
    void,
    ShareHighlightsDialogData
  >(ShareHighlightsDialogComponent, { data: { linkId: 'link-1', title: 'Why links break' } });
  await until(() => expect(dialog()).not.toBeNull());
  return { ref, sent, stop, show, store: TestBed.inject(LinkShareStore) };
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.cdk-dialog-container');
}

function q<T extends Element>(selector: string): T | null {
  return dialog()?.querySelector<T>(selector) ?? null;
}

function boxes(): HTMLInputElement[] {
  return [...(dialog()?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? [])];
}

function switchNamed(name: string): HTMLButtonElement | null {
  return q<HTMLButtonElement>(`button[role="switch"][aria-label="${name}"]`);
}

function buttonNamed(label: string): HTMLButtonElement | undefined {
  return [...(dialog()?.querySelectorAll('button') ?? [])].find(
    (button) => button.textContent?.trim() === label,
  );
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

describe('ShareHighlightsDialogComponent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelectorAll('.cdk-overlay-container > *').forEach((node) => {
      node.remove();
    });
  });

  it('lists only the own highlights, all picked, with Select all and the count', async () => {
    await open();
    await until(() => expect(boxes()).toHaveLength(3));
    expect(boxes().every((box) => box.checked)).toBe(true);
    expect(dialog()?.textContent).toContain('3 of 3 highlights');
    expect(dialog()?.textContent).not.toContain('From somebody else');
    expect(dialog()?.textContent).toContain('My note on a');

    buttonNamed('Clear all')?.click();
    await until(() => expect(dialog()?.textContent).toContain('0 of 3 highlights'));
    expect(boxes().some((box) => box.checked)).toBe(false);
    buttonNamed('Select all')?.click();
    await until(() => expect(dialog()?.textContent).toContain('3 of 3 highlights'));
  });

  it('starts with Show my notes and Show my name on, Show my digest off and only with a digest', async () => {
    await open();
    await until(() => expect(boxes()).toHaveLength(3));
    expect(switchNamed('Show my notes')?.getAttribute('aria-checked')).toBe('true');
    expect(switchNamed('Show my name')?.getAttribute('aria-checked')).toBe('true');
    expect(switchNamed('Show my digest')).toBeNull();
    expect(dialog()?.textContent).toContain('“Shared by Sam”');
  });

  it('shows Show my digest, off, when the article has a digest', async () => {
    await open({ digest: DIGEST });
    await until(() => expect(switchNamed('Show my digest')).not.toBeNull());
    expect(switchNamed('Show my digest')?.getAttribute('aria-checked')).toBe('false');
  });

  it('publishes nothing until Create link, then shows the link and copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const { sent, show } = await open();
    await until(() => expect(buttonNamed('Create link')).toBeDefined());
    expect(q('input[readonly]')).toBeNull();
    // Changes before the link exists stay local.
    switchNamed('Show my notes')?.click();
    await until(() =>
      expect(switchNamed('Show my notes')?.getAttribute('aria-checked')).toBe('false'),
    );
    expect(sent).toEqual([]);

    buttonNamed('Create link')?.click();
    await until(() => expect(q<HTMLInputElement>('input[readonly]')).not.toBeNull());
    expect(sent).toEqual([
      { highlightIds: ['a', 'b', 'c'], showNotes: false, showName: true, showDigest: false },
    ]);
    expect(q<HTMLInputElement>('input[readonly]')?.value).toBe(`https://shelfmark.test/s/${TOKEN}`);
    expect(dialog()?.textContent).toContain('Not shown in search engines');

    buttonNamed('Copy link')?.click();
    await vi.waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`https://shelfmark.test/s/${TOKEN}`),
    );
    await vi.waitFor(() =>
      expect(show).toHaveBeenCalledWith(expect.objectContaining({ title: 'Link copied' })),
    );
  });

  it('sends every change to the same link at once, in reading order', async () => {
    const share = shareOf({
      highlightIds: ['a', 'b', 'c'],
      showNotes: true,
      showName: true,
      showDigest: false,
    });
    const { sent } = await open({ share });
    await until(() => expect(boxes()).toHaveLength(3));
    expect(q<HTMLInputElement>('input[readonly]')?.value).toContain(TOKEN);

    boxes()[1]?.click();
    await until(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.highlightIds).toEqual(['a', 'c']);
    // The switches wait for the server while a change is on its way.
    await until(() => expect(switchNamed('Show my name')?.disabled).toBe(false));
    switchNamed('Show my name')?.click();
    await until(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({ highlightIds: ['a', 'c'], showName: false });
  });

  it('opens on the picks of the stored share, not on every passage', async () => {
    await open({
      share: shareOf({ highlightIds: ['b'], showNotes: false, showName: false, showDigest: false }),
    });
    await until(() => expect(boxes()).toHaveLength(3));
    expect(boxes().map((box) => box.checked)).toEqual([false, true, false]);
    expect(dialog()?.textContent).toContain('1 of 3 highlights');
    expect(switchNamed('Show my notes')?.getAttribute('aria-checked')).toBe('false');
  });

  it('does not send an empty pick: it says so and keeps the last picks', async () => {
    const { sent } = await open({
      share: shareOf({ highlightIds: ['a'], showNotes: true, showName: true, showDigest: false }),
    });
    await until(() => expect(boxes()).toHaveLength(3));
    boxes()[0]?.click();
    await until(() => expect(dialog()?.textContent).toContain('Pick at least one passage'));
    expect(sent).toEqual([]);
  });

  it('puts the switches back to the server’s answer when a change fails, and says so', async () => {
    await open({
      share: shareOf({
        highlightIds: ['a', 'b', 'c'],
        showNotes: true,
        showName: true,
        showDigest: false,
      }),
      put: () => throwError(() => mockHttpError(500)),
    });
    await until(() => expect(boxes()).toHaveLength(3));
    switchNamed('Show my notes')?.click();
    await until(() => expect(dialog()?.textContent).toContain('Couldn’t update the link'));
    expect(switchNamed('Show my notes')?.getAttribute('aria-checked')).toBe('true');
  });

  it('asks before Stop sharing; Keep sharing leaves the link, Stop closes the dialog', async () => {
    const { stop, show, ref } = await open({
      share: shareOf({ highlightIds: ['a'], showNotes: true, showName: true, showDigest: false }),
    });
    await until(() => expect(buttonNamed('Stop sharing')).toBeDefined());
    buttonNamed('Stop sharing')?.click();
    await until(() =>
      expect(dialog()?.textContent).toContain(
        'Stop sharing this link? People who open it will see that it is no longer shared.',
      ),
    );
    expect(stop).not.toHaveBeenCalled();
    // The safe answer has focus.
    expect(document.activeElement?.textContent?.trim()).toBe('Keep sharing');

    buttonNamed('Keep sharing')?.click();
    await until(() => expect(buttonNamed('Stop sharing')).toBeDefined());
    expect(q<HTMLInputElement>('input[readonly]')).not.toBeNull();
    expect(stop).not.toHaveBeenCalled();

    buttonNamed('Stop sharing')?.click();
    await until(() => expect(buttonNamed('Keep sharing')).toBeDefined());
    const closed = ref.result;
    buttonNamed('Stop sharing')?.click();
    await closed;
    expect(stop).toHaveBeenCalledWith('link-1');
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ title: 'Sharing stopped' }));
  });

  it('keeps focus on a switch while its change is on its way: no disabling, aria-busy instead', async () => {
    const answer = new Subject<LinkShareResponse>();
    const { sent } = await open({
      share: shareOf({
        highlightIds: ['a', 'b', 'c'],
        showNotes: true,
        showName: true,
        showDigest: false,
      }),
      put: () => answer,
    });
    await until(() => expect(boxes()).toHaveLength(3));
    const notes = switchNamed('Show my notes');
    notes?.focus();
    notes?.click();
    await until(() => expect(sent).toHaveLength(1));
    expect(notes?.disabled).toBe(false);
    expect(document.activeElement).toBe(notes);
    expect(q('.share-hl__settings')?.getAttribute('aria-busy')).toBe('true');
    // The next toggle is accepted at once; the store sends it right after.
    switchNamed('Show my name')?.click();
    answer.next(shareOf(sent[0]!));
    answer.complete();
    await until(() => expect(q('.share-hl__settings')?.getAttribute('aria-busy')).toBe('false'));
    expect(document.activeElement).toBe(notes);
  });

  it('gives focus back to Stop sharing after Keep sharing, and locks the picks while asking', async () => {
    await open({
      share: shareOf({ highlightIds: ['a'], showNotes: true, showName: true, showDigest: false }),
    });
    await until(() => expect(buttonNamed('Stop sharing')).toBeDefined());
    buttonNamed('Stop sharing')?.click();
    await until(() => expect(buttonNamed('Keep sharing')).toBeDefined());
    expect(boxes().every((box) => box.disabled)).toBe(true);
    expect(switchNamed('Show my notes')?.disabled).toBe(true);
    buttonNamed('Keep sharing')?.click();
    await until(() => expect(document.activeElement).toBe(buttonNamed('Stop sharing')));
    expect(boxes().some((box) => box.disabled)).toBe(false);
  });

  it('Esc inside the question only withdraws the question; the dialog stays', async () => {
    await open({
      share: shareOf({ highlightIds: ['a'], showNotes: true, showName: true, showDigest: false }),
    });
    await until(() => expect(buttonNamed('Stop sharing')).toBeDefined());
    buttonNamed('Stop sharing')?.click();
    await until(() => expect(buttonNamed('Keep sharing')).toBeDefined());
    buttonNamed('Keep sharing')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    await until(() => expect(buttonNamed('Keep sharing')).toBeUndefined());
    expect(dialog()).not.toBeNull();
    expect(document.activeElement).toBe(buttonNamed('Stop sharing'));
    // A second Esc, with no question showing, is the dialog's own.
    expect(q<HTMLInputElement>('input[readonly]')).not.toBeNull();
  });

  it('keeps the person’s picks and switches when the first Create link fails', async () => {
    await open({ put: () => throwError(() => mockHttpError(500)) });
    await until(() => expect(boxes()).toHaveLength(3));
    boxes()[1]?.click();
    switchNamed('Show my name')?.click();
    await until(() => expect(boxes()[1]?.checked).toBe(false));
    buttonNamed('Create link')?.click();
    await until(() => expect(dialog()?.textContent).toContain('Couldn’t update the link'));
    expect(boxes().map((box) => box.checked)).toEqual([true, false, true]);
    expect(switchNamed('Show my name')?.getAttribute('aria-checked')).toBe('false');
    expect(buttonNamed('Create link')).toBeDefined();
  });

  it('keeps the dialog and says so when stopping fails', async () => {
    await open({
      share: shareOf({ highlightIds: ['a'], showNotes: true, showName: true, showDigest: false }),
      stop: () => throwError(() => mockHttpError(500)),
    });
    await until(() => expect(buttonNamed('Stop sharing')).toBeDefined());
    buttonNamed('Stop sharing')?.click();
    await until(() => expect(buttonNamed('Keep sharing')).toBeDefined());
    buttonNamed('Stop sharing')?.click();
    await until(() => expect(dialog()?.textContent).toContain('Couldn’t update the link'));
    expect(q<HTMLInputElement>('input[readonly]')).not.toBeNull();
  });

  it('explains a demo account instead of offering the link', async () => {
    await open({ user: { name: 'Demo', isDemo: true } });
    await until(() =>
      expect(dialog()?.textContent).toContain('Demo accounts can’t share highlights'),
    );
    expect(buttonNamed('Create link')).toBeUndefined();
  });

  it('says there is nothing to share without an own highlight, and offers Try again on a failed load', async () => {
    await open({ highlights: [] });
    await until(() =>
      expect(dialog()?.textContent).toContain('Highlight a passage in the article first'),
    );
    TestBed.resetTestingModule();
    document.querySelectorAll('.cdk-overlay-container > *').forEach((node) => node.remove());

    await open({ list: () => throwError(() => mockHttpError(500)) });
    await until(() =>
      expect(dialog()?.textContent).toContain('Couldn’t load the sharing settings'),
    );
    expect(buttonNamed('Try again')).toBeDefined();
  });

  it('has no accessibility violations', async () => {
    await open({
      share: shareOf({ highlightIds: ['a'], showNotes: true, showName: true, showDigest: false }),
      digest: DIGEST,
    });
    await until(() => expect(boxes()).toHaveLength(3));
    expect(await axeViolations(dialog() as HTMLElement)).toEqual([]);
  });
});
