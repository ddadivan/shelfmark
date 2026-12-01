import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  DIGEST_KIND,
  DIGEST_SOURCE,
  HIGHLIGHT_ORIGIN,
  type PublicHighlightsResponse,
} from '@shelfmark/contracts';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth.store';
import { MockHighlightsData } from '../../highlights/mock/mock-highlights-data';
import { MockLibraryData } from '../../links/mock/mock-library-data';
import { MockDigestApi } from '../../reader/digest/mock/mock-digest.api';
import { MockLinkShareApi } from '../../reader/share/mock/mock-link-share.api';
import { MockLinkShareData } from '../../reader/share/mock/mock-link-share-data';
import { MOCK_LINK_SHARES_STORAGE_KEY } from '../../reader/share/mock/models/mock-link-shares-storage-key.const';
import { MockSharedHighlightsApi } from './mock-shared-highlights.api';

type User = { id: string; name: string; isDemo: boolean };
const OWNER: User = { id: 'owner', name: 'Sam Rivers', isDemo: false };
const RECIPIENT: User = { id: 'recipient', name: 'Ada Lovelace', isDemo: false };

function setup() {
  localStorage.removeItem(MOCK_LINK_SHARES_STORAGE_KEY);
  const user = signal<User | null>(OWNER);
  TestBed.configureTestingModule({
    providers: [{ provide: AuthStore, useValue: { user } }],
  });
  const highlights = TestBed.inject(MockHighlightsData);
  const own = highlights.listItems().filter((item) => item.origin === HIGHLIGHT_ORIGIN.Own);
  const linkId = own.find(
    (item) => own.filter((other) => other.linkId === item.linkId).length >= 2,
  )?.linkId;
  if (linkId === undefined) throw new Error('The mock library has no link with two highlights');
  const items = highlights.sorted(linkId).filter((item) => item.origin === HIGHLIGHT_ORIGIN.Own);
  return {
    user,
    highlights,
    linkId,
    items,
    owner: TestBed.inject(MockLinkShareApi),
    api: TestBed.inject(MockSharedHighlightsApi),
    library: TestBed.inject(MockLibraryData),
    shares: TestBed.inject(MockLinkShareData),
    digests: TestBed.inject(MockDigestApi),
  };
}

async function status(promise: Promise<unknown>): Promise<number> {
  try {
    await promise;
    return 0;
  } catch (error) {
    return error instanceof HttpErrorResponse ? error.status : -1;
  }
}

describe('MockSharedHighlightsApi', () => {
  afterEach(() => localStorage.removeItem(MOCK_LINK_SHARES_STORAGE_KEY));

  describe('the public page', () => {
    it('is an allow-list: the picked passages, the first name, the original, nothing else', async () => {
      const { owner, api, linkId, items, library } = setup();
      const picked = items.slice(0, 2);
      const share = await firstValueFrom(
        owner.put(linkId, {
          highlightIds: picked.map((item) => item.id),
          showNotes: true,
          showName: true,
          showDigest: false,
        }),
      );
      const page = await firstValueFrom(api.page(share.token ?? ''));
      const link = library.links.find((item) => item.id === linkId);

      expect(Object.keys(page).sort()).toEqual([
        'digest',
        'items',
        'link',
        'sharedBy',
        'updatedAt',
      ]);
      expect(Object.keys(page.link).sort()).toEqual([
        'faviconPath',
        'host',
        'minutes',
        'title',
        'url',
      ]);
      expect(page.sharedBy).toBe('Sam');
      expect(page.link).toMatchObject({ title: link?.title, url: link?.url });
      expect(page.items.map((item) => item.text)).toEqual(picked.map((item) => item.text));
      expect(page.items.every((item) => Object.keys(item).sort().join() === 'note,text')).toBe(
        true,
      );
      expect(page.digest).toBeNull();
      // Never an id of the owner's rows or the stored copy.
      expect(JSON.stringify(page)).not.toContain(picked[0]?.id ?? '?');
    });

    it('shows the notes, the name and the digest only while their switches are on', async () => {
      const { owner, api, linkId, items, highlights, digests } = setup();
      const noted = { ...items[0]!, note: 'My private note' };
      highlights.replace(noted);
      // A saved digest, as the Digest tab stores it.
      await firstValueFrom(
        digests.put(linkId, {
          kind: DIGEST_KIND.KeyPoints,
          goal: '',
          points: ['Links rot quietly'],
          quoteIds: [],
          source: DIGEST_SOURCE.User,
        }),
      );
      const ids = [noted.id];
      const all = await firstValueFrom(
        owner.put(linkId, { highlightIds: ids, showNotes: true, showName: true, showDigest: true }),
      );
      const on: PublicHighlightsResponse = await firstValueFrom(api.page(all.token ?? ''));
      expect(on.items[0]?.note).toBe('My private note');
      expect(on.sharedBy).toBe('Sam');
      expect(on.digest).toEqual({
        kind: DIGEST_KIND.KeyPoints,
        goal: '',
        points: ['Links rot quietly'],
      });

      await firstValueFrom(
        owner.put(linkId, {
          highlightIds: ids,
          showNotes: false,
          showName: false,
          showDigest: false,
        }),
      );
      const off = await firstValueFrom(api.page(all.token ?? ''));
      expect(off.items[0]?.note).toBeNull();
      expect(off.sharedBy).toBeNull();
      expect(off.digest).toBeNull();
      expect(JSON.stringify(off)).not.toContain('My private note');
    });

    it('is the same 404 for a malformed, unknown or stopped token', async () => {
      const { owner, api, linkId, items } = setup();
      const share = await firstValueFrom(
        owner.put(linkId, {
          highlightIds: [items[0]!.id],
          showNotes: true,
          showName: true,
          showDigest: false,
        }),
      );
      expect(await status(firstValueFrom(api.page('short')))).toBe(404);
      expect(await status(firstValueFrom(api.page('a'.repeat(22))))).toBe(404);
      expect(await status(firstValueFrom(api.page(share.token ?? '')))).toBe(0);
      await firstValueFrom(owner.stop(linkId));
      expect(await status(firstValueFrom(api.page(share.token ?? '')))).toBe(404);
    });
  });

  describe('Save to my shelf', () => {
    async function shared(setupResult: ReturnType<typeof setup>, patch = {}) {
      const { owner, linkId, items } = setupResult;
      const share = await firstValueFrom(
        owner.put(linkId, {
          highlightIds: items.slice(0, 2).map((item) => item.id),
          showNotes: true,
          showName: true,
          showDigest: false,
          ...patch,
        }),
      );
      return share.token ?? '';
    }

    it('needs a session', async () => {
      const s = setup();
      const token = await shared(s);
      s.user.set(null);
      expect(await status(firstValueFrom(s.api.save(token)))).toBe(401);
    });

    it('adds the sender’s passages as read-only copies "from Sam" to a link the person has', async () => {
      const s = setup();
      const token = await shared(s);
      s.user.set(RECIPIENT);
      // The recipient is somebody else in the same library: drop the owner's own marks first.
      const before = s.highlights.itemsOf(s.linkId);
      s.highlights.setItems(
        s.linkId,
        before.filter((item) => !s.items.slice(0, 2).some((own) => own.id === item.id)),
      );

      const saved = await firstValueFrom(s.api.save(token));
      expect(saved).toEqual({ linkId: s.linkId, created: false, added: 2 });
      const copies = s.highlights
        .itemsOf(s.linkId)
        .filter((item) => item.origin === HIGHLIGHT_ORIGIN.Received);
      expect(copies).toHaveLength(2);
      expect(copies.every((item) => item.fromName === 'Sam')).toBe(true);
      expect(copies.map((item) => item.text).sort()).toEqual(
        s.items
          .slice(0, 2)
          .map((item) => item.text)
          .sort(),
      );
      // Saving again adds nothing: repeats are not added twice.
      expect(await firstValueFrom(s.api.save(token))).toMatchObject({ created: false, added: 0 });
    });

    it('leaves the notes and the name out of the copies while the share hides them', async () => {
      const s = setup();
      const noted = { ...s.items[0]!, note: 'Keep this to myself' };
      s.highlights.replace(noted);
      const token = await shared(s, { showNotes: false, showName: false });
      s.user.set(RECIPIENT);
      s.highlights.setItems(
        s.linkId,
        s.highlights.itemsOf(s.linkId).filter((item) => item.origin !== HIGHLIGHT_ORIGIN.Own),
      );
      await firstValueFrom(s.api.save(token));
      const copies = s.highlights
        .itemsOf(s.linkId)
        .filter((item) => item.origin === HIGHLIGHT_ORIGIN.Received);
      expect(copies.length).toBeGreaterThan(0);
      expect(copies.every((item) => item.note === null && item.fromName === null)).toBe(true);
    });

    it('saves a link the person does not have into Unsorted', async () => {
      const s = setup();
      const token = await shared(s);
      s.user.set(RECIPIENT);
      // The recipient does not have this address yet.
      const record = s.shares.byToken(token)!;
      s.shares.save([
        { ...record, snapshot: { ...record.snapshot, url: 'https://new-to-me.example/post' } },
      ]);
      const count = s.library.links.length;
      const saved = await firstValueFrom(s.api.save(token));
      expect(saved.created).toBe(true);
      expect(s.library.links).toHaveLength(count + 1);
      const link = s.library.links.find((item) => item.id === saved.linkId);
      expect(link).toMatchObject({ url: 'https://new-to-me.example/post', folderId: null });
      expect(saved.added).toBe(2);
      // Passages that are not in the text of the new link are kept as "not in the current copy".
      expect(s.highlights.itemsOf(saved.linkId).every((item) => item.fromName === 'Sam')).toBe(
        true,
      );
    });

    it('adds nothing when the owner opens their own page', async () => {
      const s = setup();
      const token = await shared(s);
      expect(await firstValueFrom(s.api.save(token))).toEqual({
        linkId: s.linkId,
        created: false,
        added: 0,
      });
    });

    it('404s for a stopped share', async () => {
      const s = setup();
      const token = await shared(s);
      await firstValueFrom(s.owner.stop(s.linkId));
      s.user.set(RECIPIENT);
      expect(await status(firstValueFrom(s.api.save(token)))).toBe(404);
    });
  });
});
