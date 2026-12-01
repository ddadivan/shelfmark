import { HttpStatusCode } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  displayHost,
  HIGHLIGHT_ERROR_MESSAGE,
  HIGHLIGHT_ORIGIN,
  LINK_ERROR_MESSAGE,
  LINK_SHARE_ERROR_MESSAGE,
  LINK_SHARE_LIMIT,
  LINK_SHARE_PAGE_PREFIX,
  type Highlight,
  type LinkShareResponse,
  type UpdateLinkShareRequest,
} from '@shelfmark/contracts';
import { defer, delay, of, throwError, type Observable } from 'rxjs';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { AuthStore } from '../../../../core/auth/auth.store';
import { MockHighlightsData } from '../../../highlights/mock/mock-highlights-data';
import { MockLibraryData } from '../../../links/mock/mock-library-data';
import { MOCK_LATENCY_MS } from '../../../links/models/mock-latency.const';
import { MockDigestApi } from '../../digest/mock/mock-digest.api';
import type { LinkShareApi } from '../models/link-share-api.interface';
import { MockLinkShareData } from './mock-link-share-data';
import { mockFirstName } from './mock-first-name';
import { mockShareToken } from './mock-share-token';
import type { MockLinkShareRecord } from './models/mock-link-share-record.interface';
import type { MockLinkShareSnapshot } from './models/mock-link-share-snapshot.interface';

/** Reading speed for the "N min read" of the page. */
const WORDS_PER_MINUTE = 200;

/**
 * MOCK (Shelf): the owner side of an article's highlights page, in step with the API of ADR 0063
 * section 4: one share per article, `PUT` creates it with a new token or changes the same one
 * (the token never changes while it lives), at least one pick (400), only own highlights of that
 * link (404 for any other id), demo accounts 403, the per-user cap 409, an unknown link 404, `DELETE`
 * stops it at once (idempotent) and the token is gone for good. The shares live in `localStorage`
 * (`MockLinkShareData`), together with a copy of what the public page shows.
 */
@Service()
export class MockLinkShareApi implements LinkShareApi {
  private readonly data = inject(MockLinkShareData);
  private readonly highlights = inject(MockHighlightsData);
  private readonly library = inject(MockLibraryData);
  private readonly digests = inject(MockDigestApi);
  private readonly auth = inject(AuthStore);

  get(linkId: string): Observable<LinkShareResponse> {
    return this.answer(() => {
      this.requireLink(linkId);
      return this.response(this.data.byLink(linkId));
    }, MOCK_LATENCY_MS.List);
  }

  put(linkId: string, request: UpdateLinkShareRequest): Observable<LinkShareResponse> {
    return this.answer(() => {
      const user = this.auth.user();
      if (user?.isDemo) {
        throw mockHttpError(HttpStatusCode.Forbidden, LINK_SHARE_ERROR_MESSAGE.DemoUser);
      }
      this.requireLink(linkId);
      const ids = [...new Set(request.highlightIds)];
      if (ids.length === 0) {
        throw mockHttpError(HttpStatusCode.BadRequest, LINK_SHARE_ERROR_MESSAGE.NoHighlights);
      }
      const own = this.ownHighlights(linkId);
      const picked = ids.map((id) => own.find((item) => item.id === id));
      if (picked.some((item) => item === undefined)) {
        throw mockHttpError(HttpStatusCode.NotFound, HIGHLIGHT_ERROR_MESSAGE.NotFound);
      }
      const records = this.data.records();
      const existing = records.find((record) => record.linkId === linkId);
      if (!existing && records.length >= LINK_SHARE_LIMIT.PerUserMax) {
        throw mockHttpError(HttpStatusCode.Conflict, LINK_SHARE_ERROR_MESSAGE.LimitReached);
      }
      const record: MockLinkShareRecord = {
        token: existing?.token ?? mockShareToken(),
        linkId,
        ownerId: user?.id ?? '',
        ownerName: mockFirstName(user?.name ?? ''),
        highlightIds: ids,
        showNotes: request.showNotes,
        showName: request.showName,
        showDigest: request.showDigest,
        updatedAt: new Date().toISOString(),
        snapshot: this.snapshot(linkId, ids),
      };
      this.data.save([...records.filter((entry) => entry.linkId !== linkId), record]);
      return this.response(record);
    }, MOCK_LATENCY_MS.Create);
  }

  stop(linkId: string): Observable<void> {
    return this.answer(() => {
      this.requireLink(linkId);
      this.data.save(this.data.records().filter((record) => record.linkId !== linkId));
    }, MOCK_LATENCY_MS.Create);
  }

  private answer<T>(run: () => T, latency: number): Observable<T> {
    return defer(() => {
      try {
        return of(run());
      } catch (error) {
        return throwError(() => error);
      }
    }).pipe(delay(latency));
  }

  private requireLink(linkId: string): void {
    if (!this.library.links.some((link) => link.id === linkId)) {
      throw mockHttpError(HttpStatusCode.NotFound, LINK_ERROR_MESSAGE.NotFound);
    }
  }

  private ownHighlights(linkId: string): Highlight[] {
    return this.highlights.sorted(linkId).filter((item) => item.origin === HIGHLIGHT_ORIGIN.Own);
  }

  /**
   * The ids of the picks that are still the person's highlights of the link, in reading order. A
   * reload gives the mock highlights new ids, so a pick is also found again by its passage.
   */
  private liveIds(record: MockLinkShareRecord): string[] {
    const own = this.ownHighlights(record.linkId);
    const picked = new Set<string>();
    for (const id of record.highlightIds) {
      const text = record.snapshot.items.find((item) => item.id === id)?.text;
      const found = own.find((item) => item.id === id) ?? own.find((item) => item.text === text);
      if (found) {
        picked.add(found.id);
      }
    }
    return own.filter((item) => picked.has(item.id)).map((item) => item.id);
  }

  private response(record: MockLinkShareRecord | undefined): LinkShareResponse {
    if (!record) {
      return {
        enabled: false,
        token: null,
        path: null,
        highlightIds: [],
        showNotes: true,
        showName: true,
        showDigest: false,
        updatedAt: null,
      };
    }
    return {
      enabled: true,
      token: record.token,
      path: `${LINK_SHARE_PAGE_PREFIX}${record.token}`,
      highlightIds: this.liveIds(record),
      showNotes: record.showNotes,
      showName: record.showName,
      showDigest: record.showDigest,
      updatedAt: record.updatedAt,
    };
  }

  private snapshot(linkId: string, ids: readonly string[]): MockLinkShareSnapshot {
    const link = this.library.links.find((item) => item.id === linkId);
    const words = this.highlights.canonical(linkId)?.text.split(/\s+/u).length ?? 0;
    const digest = this.digests.peek(linkId);
    return {
      title: link?.title ?? '',
      url: link?.url ?? '',
      host: displayHost(link?.url ?? ''),
      minutes: words > 0 ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : null,
      items: this.ownHighlights(linkId)
        .filter((item) => ids.includes(item.id))
        .map((item) => ({ id: item.id, text: item.text, note: item.note })),
      digest: digest ? { kind: digest.kind, goal: digest.goal, points: digest.points } : null,
    };
  }
}
