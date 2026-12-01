import { HttpStatusCode } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  HIGHLIGHT_LIMIT,
  LINK_LIMIT,
  type Highlight,
  type HighlightArticleGroup,
  type HighlightArticlesResponse,
  type HighlightLinkRef,
  type HighlightListItem,
  type HighlightListQuery,
  type HighlightListResponse,
  type HighlightRevisitResponse,
  type HighlightSummaryResponse,
} from '@shelfmark/contracts';
import { defer, delay, of, throwError, type Observable } from 'rxjs';
import { mockHttpError } from '../../../core/api/mock-http-error';
import { MS_PER_DAY } from '../../../core/models/ms-per-day.const';
import { MOCK_LATENCY_MS } from '../../links/models/mock-latency.const';
import type { HighlightsLibraryApi } from '../models/highlights-library-api.interface';
import { MockHighlightsData } from './mock-highlights-data';

/** The search words: split on white space, at most `LINK_LIMIT.QueryTermsMax` (the API's rule). */
function termsOf(q: string | undefined): string[] {
  return (q ?? '')
    .split(/\s+/)
    .filter((term) => term !== '')
    .slice(0, LINK_LIMIT.QueryTermsMax)
    .map((term) => term.toLowerCase());
}

/** Every word is in the passage or the note, case-insensitively (the API's `ILIKE` per word). */
function matches(item: Highlight, terms: readonly string[]): boolean {
  const haystack = `${item.text}\n${item.note ?? ''}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

/** The highlight of a list item (the API sends the link once, on the group). */
function withoutLink(item: HighlightListItem): Highlight {
  const { link: _link, ...highlight } = item;
  void _link;
  return highlight;
}

function encodeCursor(position: string): string {
  return btoa(encodeURIComponent(position));
}

function decodeCursor(cursor: string | undefined): string | null {
  if (cursor === undefined) {
    return null;
  }
  try {
    return decodeURIComponent(atob(cursor));
  } catch {
    return null;
  }
}

/**
 * MOCK (Shelf): `GET /api/highlights` (newest first or by article, with the search words and a
 * keyset cursor), `/summary` and `/revisit` over `MockHighlightsData`, like the API of ADR 0063:
 * only highlights of live links, the words matched over the passage and the note, groups newest highlight
 * first (ties by link id) with the first two passages and the whole count, Revisit random (anchored ones only, so
 * "Open at this place" always has a place) and at least `RevisitMinAgeDays` old, never one of `exclude` (at most `RevisitExcludeMax` ids).
 */
@Service()
export class MockHighlightsLibraryApi implements HighlightsLibraryApi {
  private readonly data = inject(MockHighlightsData);

  list(query: HighlightListQuery): Observable<HighlightListResponse> {
    return defer(() => {
      const terms = termsOf(query.q);
      const limit = query.limit ?? HIGHLIGHT_LIMIT.ListPageMax;
      const sorted = this.data
        .listItems()
        .filter((item) => matches(item, terms))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      const after = decodeCursor(query.cursor);
      const start = after === null ? 0 : sorted.findIndex((item) => item.id === after) + 1;
      const items = sorted.slice(start, start + limit);
      const last = items.at(-1);
      const more = start + limit < sorted.length;
      return of<HighlightListResponse>({
        items,
        nextCursor: more && last ? encodeCursor(last.id) : null,
      });
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  articles(query: HighlightListQuery): Observable<HighlightArticlesResponse> {
    return defer(() => {
      const terms = termsOf(query.q);
      const limit = query.limit ?? HIGHLIGHT_LIMIT.ListPageMax;
      const byLink = new Map<string, { link: HighlightLinkRef; items: HighlightListItem[] }>();
      for (const item of this.data.listItems()) {
        if (matches(item, terms)) {
          const entry = byLink.get(item.link.id) ?? { link: item.link, items: [] };
          entry.items.push(item);
          byLink.set(item.link.id, entry);
        }
      }
      const latest = (items: HighlightListItem[]): string =>
        items.reduce((max, item) => (item.createdAt > max ? item.createdAt : max), '');
      const groups: HighlightArticleGroup[] = [...byLink.values()]
        .map(({ link, items }) => ({
          at: latest(items),
          group: { link, count: items.length, items: items.slice(0, 2).map(withoutLink) },
        }))
        .sort((a, b) => b.at.localeCompare(a.at) || a.group.link.id.localeCompare(b.group.link.id))
        .map(({ group }) => group);
      const after = decodeCursor(query.cursor);
      const start = after === null ? 0 : groups.findIndex((group) => group.link.id === after) + 1;
      const page = groups.slice(start, start + limit);
      const last = page.at(-1);
      return of<HighlightArticlesResponse>({
        groups: page,
        nextCursor: start + limit < groups.length && last ? encodeCursor(last.link.id) : null,
        total: groups.reduce((sum, group) => sum + group.count, 0),
        articles: groups.length,
      });
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  summary(): Observable<HighlightSummaryResponse> {
    return defer(() => {
      const items = this.data.listItems();
      return of<HighlightSummaryResponse>({
        highlights: items.length,
        articles: new Set(items.map((item) => item.link.id)).size,
      });
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  revisit(exclude: readonly string[] = []): Observable<HighlightRevisitResponse> {
    return defer(() => {
      if (exclude.length > HIGHLIGHT_LIMIT.RevisitExcludeMax) {
        return throwError(() =>
          mockHttpError(
            HttpStatusCode.BadRequest,
            `exclude must contain no more than ${HIGHLIGHT_LIMIT.RevisitExcludeMax} elements`,
          ),
        );
      }
      const skipped = new Set(exclude);
      const before = Date.now() - HIGHLIGHT_LIMIT.RevisitMinAgeDays * MS_PER_DAY;
      const pool = this.data
        .listItems()
        .filter(
          (item) => item.anchored && !skipped.has(item.id) && Date.parse(item.createdAt) <= before,
        );
      // The answer is random, like the API's.
      const shuffled = pool
        .map((item) => ({ item, key: Math.random() }))
        .sort((a, b) => a.key - b.key)
        .map(({ item }) => item);
      return of<HighlightRevisitResponse>({
        items: shuffled.slice(0, HIGHLIGHT_LIMIT.RevisitCount),
      });
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }
}
