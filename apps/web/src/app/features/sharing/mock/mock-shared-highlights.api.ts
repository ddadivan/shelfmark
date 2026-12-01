import { HttpStatusCode } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  LINK_SHARE_ERROR_MESSAGE,
  SHARE_TOKEN_PATTERN,
  type Highlight,
  type PublicHighlightsResponse,
  type SaveSharedHighlightsResponse,
} from '@shelfmark/contracts';
import {
  defer,
  delay,
  firstValueFrom,
  from,
  of,
  switchMap,
  throwError,
  type Observable,
} from 'rxjs';
import { mockHttpError } from '../../../core/api/mock-http-error';
import { AuthStore } from '../../../core/auth/auth.store';
import { MockHighlightsData, newMockHighlightId } from '../../highlights/mock/mock-highlights-data';
import { MockLibraryData } from '../../links/mock/mock-library-data';
import { MockLinksApi } from '../../links/mock/mock-links.api';
import { MOCK_LATENCY_MS } from '../../links/models/mock-latency.const';
import { MockDigestApi } from '../../reader/digest/mock/mock-digest.api';
import { blockNumberAt } from '../../reader/highlights/utils/block-number-at';
import { MockLinkShareData } from '../../reader/share/mock/mock-link-share-data';
import type { MockLinkShareItem } from '../../reader/share/mock/models/mock-link-share-item.interface';
import type { MockLinkShareRecord } from '../../reader/share/mock/models/mock-link-share-record.interface';
import type { SharedHighlightsApi } from '../models/shared-highlights-api.interface';

function notFound(): Error {
  return mockHttpError(HttpStatusCode.NotFound, LINK_SHARE_ERROR_MESSAGE.NotFound);
}

/** The address compared the way the API's normalised URL is: no case, fragment or trailing slash. */
function normalised(url: string): string {
  return url.trim().replace(/#.*$/u, '').replace(/\/+$/u, '').toLowerCase();
}

/**
 * MOCK (Shelf): the recipient side of a highlights share, in step with the API of ADR 0063: one
 * 404 for a malformed, unknown or stopped token, and an allow-list answer (the picked passages,
 * notes only while "Show my notes" is on, the first name only while "Show my name" is on, the
 * Digest only while "Show my digest" is on, the original address, never the copy or any id).
 * Save to my shelf needs a session (401), reuses a link the person already has (`created: false`)
 * or saves it into Unsorted, then adds the passages as read-only copies "from <name>" (repeats are
 * not added again; the notes only while the share shows them). Opening your own page adds nothing.
 */
@Service()
export class MockSharedHighlightsApi implements SharedHighlightsApi {
  private readonly shares = inject(MockLinkShareData);
  private readonly highlights = inject(MockHighlightsData);
  private readonly library = inject(MockLibraryData);
  private readonly links = inject(MockLinksApi);
  private readonly digests = inject(MockDigestApi);
  private readonly auth = inject(AuthStore);

  page(token: string): Observable<PublicHighlightsResponse> {
    return defer(() => {
      const record = this.record(token);
      if (!record) {
        return throwError(notFound);
      }
      const { snapshot } = record;
      return of<PublicHighlightsResponse>({
        sharedBy: record.showName && record.ownerName !== '' ? record.ownerName : null,
        updatedAt: record.updatedAt,
        link: {
          title: snapshot.title,
          url: snapshot.url,
          host: snapshot.host,
          minutes: snapshot.minutes,
          faviconPath: null,
        },
        items: this.items(record).map((item) => ({
          text: item.text,
          note: record.showNotes ? item.note : null,
        })),
        digest: record.showDigest ? this.digest(record) : null,
      });
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  save(token: string): Observable<SaveSharedHighlightsResponse> {
    return defer(() => {
      const user = this.auth.user();
      if (!user) {
        return throwError(() => mockHttpError(HttpStatusCode.Unauthorized, 'Unauthorized'));
      }
      const record = this.record(token);
      if (!record) {
        return throwError(notFound);
      }
      if (record.ownerId === user.id) {
        return of({ linkId: record.linkId, created: false, added: 0 });
      }
      const wanted = normalised(record.snapshot.url);
      const existing = this.library.links.find((link) => normalised(link.url) === wanted);
      return (
        existing
          ? of({ linkId: existing.id, created: false })
          : from(
              firstValueFrom(
                this.links.create({
                  url: record.snapshot.url,
                  title: record.snapshot.title,
                  applyRules: false,
                  idempotencyKey: globalThis.crypto.randomUUID(),
                }),
              ),
            ).pipe(switchMap((link) => of({ linkId: link.id, created: true })))
      ).pipe(
        switchMap(({ linkId, created }) =>
          of({ linkId, created, added: this.addCopies(linkId, record) }),
        ),
      );
    }).pipe(delay(MOCK_LATENCY_MS.Create));
  }

  /** The share while it lives; a malformed token is the same miss. */
  private record(token: string): MockLinkShareRecord | undefined {
    return SHARE_TOKEN_PATTERN.test(token) ? this.shares.byToken(token) : undefined;
  }

  /** The picked passages: the person's live text where this context still has it, else the copy. */
  private items(record: MockLinkShareRecord): MockLinkShareItem[] {
    return record.snapshot.items.map((item) => {
      const live = this.highlights.find(item.id);
      return live && live.origin === HIGHLIGHT_ORIGIN.Own
        ? { id: item.id, text: live.text, note: live.note }
        : item;
    });
  }

  private digest(record: MockLinkShareRecord): PublicHighlightsResponse['digest'] {
    const live = this.digests.peek(record.linkId);
    const digest = live ?? record.snapshot.digest;
    return digest ? { kind: digest.kind, goal: digest.goal, points: digest.points } : null;
  }

  private addCopies(linkId: string, record: MockLinkShareRecord): number {
    const stored = this.highlights.itemsOf(linkId);
    const known = new Set(
      stored.filter((item) => item.origin === HIGHLIGHT_ORIGIN.Received).map((item) => item.text),
    );
    const canonical = this.highlights.canonical(linkId);
    const fromName = record.showName && record.ownerName !== '' ? record.ownerName : null;
    const now = new Date().toISOString();
    const added: Highlight[] = [];
    for (const item of this.items(record)) {
      if (known.has(item.text) || stored.length + added.length >= HIGHLIGHT_LIMIT.PerLinkMax) {
        continue;
      }
      known.add(item.text);
      const at = canonical ? canonical.text.indexOf(item.text) : -1;
      added.push({
        id: newMockHighlightId(),
        linkId,
        text: item.text,
        note: record.showNotes ? item.note : null,
        origin: HIGHLIGHT_ORIGIN.Received,
        fromName,
        anchored: canonical !== null && at >= 0,
        startOffset: at >= 0 ? at : 0,
        endOffset: at >= 0 ? at + item.text.length : item.text.length,
        blockNumber: canonical && at >= 0 ? blockNumberAt(canonical.segments, at) : null,
        createdAt: now,
        updatedAt: now,
      });
    }
    if (added.length > 0) {
      this.highlights.setItems(linkId, [...stored, ...added]);
    }
    return added.length;
  }
}
