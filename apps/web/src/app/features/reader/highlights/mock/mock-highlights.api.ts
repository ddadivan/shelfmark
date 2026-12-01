import { HttpStatusCode } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  HIGHLIGHT_ERROR_MESSAGE,
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  readerArticleText,
  type CreateHighlightRequest,
  type Highlight,
  type LinkHighlightsResponse,
  type ReaderText,
  type UpdateHighlightRequest,
} from '@shelfmark/contracts';
import { defer, delay, of, throwError, type Observable } from 'rxjs';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { MockLibraryData } from '../../../links/mock/mock-library-data';
import { MOCK_LATENCY_MS } from '../../../links/models/mock-latency.const';
import { mockReaderArticle } from '../../mock/mock-reader-article';
import type { HighlightsApi } from '../models/highlights-api.interface';
import { blockNumberAt } from '../utils/block-number-at';
import { normaliseNote } from '../utils/normalise-note';

/** Control characters other than the line break and the tab (the API refuses them in a note). */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/** The passage of the demo orphan: it is in no mock article, so it lands in "Not in the current copy". */
const ORPHAN_TEXT = 'This sentence was in an earlier copy of the page.';
const ORPHAN_NOTE = 'Kept from the first time I read it.';

let nextId = 0;

function newId(): string {
  nextId += 1;
  return globalThis.crypto?.randomUUID?.() ?? `mock-highlight-${nextId}`;
}

/**
 * MOCK (Shelf): highlights in memory (a reload forgets them), in step with the API of ADR 0063
 * until `hl-api` is merged: `HIGHLIGHT_ENDPOINT` shapes, the same checks (passage 1 to
 * `TextMax` characters, a trimmed note of at most `NoteMax` without control characters, 404 for a
 * link that is not in the mock library, 409 `NoCopy` / `Stale` / `Overlap`, the per-link cap, a
 * note edit on a received highlight is a 404, Remove works on both). The canonical text is
 * `readerArticleText` of the mock article of the link. The first readable link of the library
 * starts with one orphaned highlight, so the "Not in the current copy" group can be seen.
 */
@Service()
export class MockHighlightsApi implements HighlightsApi {
  private readonly library = inject(MockLibraryData);
  private readonly byLink = new Map<string, Highlight[]>();
  private readonly texts = new Map<string, ReaderText | null>();

  list(linkId: string): Observable<LinkHighlightsResponse> {
    return defer(() => {
      if (!this.hasLink(linkId)) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.NotFound, HIGHLIGHT_ERROR_MESSAGE.NotFound),
        );
      }
      return of({ items: this.sorted(linkId) });
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  create(linkId: string, request: CreateHighlightRequest): Observable<Highlight> {
    return defer(() => {
      const problems = this.validateCreate(request);
      if (problems.length > 0) {
        return throwError(() => mockHttpError(HttpStatusCode.BadRequest, problems));
      }
      if (!this.hasLink(linkId)) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.NotFound, HIGHLIGHT_ERROR_MESSAGE.NotFound),
        );
      }
      const canonical = this.canonical(linkId);
      if (!canonical) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.Conflict, HIGHLIGHT_ERROR_MESSAGE.NoCopy),
        );
      }
      const { startOffset, endOffset, text } = request;
      if (canonical.text.slice(startOffset, endOffset) !== text) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.Conflict, HIGHLIGHT_ERROR_MESSAGE.Stale),
        );
      }
      const own = this.itemsOf(linkId).filter(
        (item) => item.origin === HIGHLIGHT_ORIGIN.Own && item.anchored,
      );
      if (own.some((item) => startOffset < item.endOffset && item.startOffset < endOffset)) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.Conflict, HIGHLIGHT_ERROR_MESSAGE.Overlap),
        );
      }
      if (this.itemsOf(linkId).length >= HIGHLIGHT_LIMIT.PerLinkMax) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.Conflict, HIGHLIGHT_ERROR_MESSAGE.PerLink),
        );
      }
      const now = new Date().toISOString();
      const created: Highlight = {
        id: newId(),
        linkId,
        text,
        note: normaliseNote(request.note),
        origin: HIGHLIGHT_ORIGIN.Own,
        fromName: null,
        anchored: true,
        startOffset,
        endOffset,
        blockNumber: blockNumberAt(canonical.segments, startOffset),
        createdAt: now,
        updatedAt: now,
      };
      this.byLink.set(linkId, [...this.itemsOf(linkId), created]);
      return of(created);
    }).pipe(delay(MOCK_LATENCY_MS.Create));
  }

  update(id: string, request: UpdateHighlightRequest): Observable<Highlight> {
    return defer(() => {
      const found = this.find(id);
      if (!found || found.origin !== HIGHLIGHT_ORIGIN.Own) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.NotFound, HIGHLIGHT_ERROR_MESSAGE.NotFound),
        );
      }
      const note = request.note;
      if (note !== null && (typeof note !== 'string' || CONTROL_CHARACTERS.test(note))) {
        return throwError(() => mockHttpError(HttpStatusCode.BadRequest, 'note is not valid'));
      }
      if (note !== null && note.trim().length > HIGHLIGHT_LIMIT.NoteMax) {
        return throwError(() =>
          mockHttpError(
            HttpStatusCode.BadRequest,
            `note must be shorter than or equal to ${HIGHLIGHT_LIMIT.NoteMax} characters`,
          ),
        );
      }
      const updated: Highlight = {
        ...found,
        note: normaliseNote(note),
        updatedAt: new Date().toISOString(),
      };
      this.replace(updated);
      return of(updated);
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  remove(id: string): Observable<void> {
    return defer(() => {
      const found = this.find(id);
      if (!found) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.NotFound, HIGHLIGHT_ERROR_MESSAGE.NotFound),
        );
      }
      this.byLink.set(
        found.linkId,
        this.itemsOf(found.linkId).filter((item) => item.id !== id),
      );
      return of(undefined);
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  /** How many highlights the person has in all (Ask your shelf's "Looked through your N highlights"). */
  count(): number {
    return this.library.links.reduce((sum, link) => sum + this.itemsOf(link.id).length, 0);
  }

  /** The ids of the person's highlights of a link now (the mock Digest keeps only those as quotes). */
  idsOf(linkId: string): ReadonlySet<string> {
    return new Set(this.itemsOf(linkId).map((item) => item.id));
  }

  private validateCreate(request: CreateHighlightRequest): string[] {
    const problems: string[] = [];
    const { startOffset, endOffset, text, note } = request;
    if (!Number.isInteger(startOffset) || startOffset < 0) {
      problems.push('startOffset must be a non-negative integer');
    }
    if (!Number.isInteger(endOffset) || endOffset <= startOffset) {
      problems.push('endOffset must be an integer greater than startOffset');
    }
    if (typeof text !== 'string' || text.length < 1 || text.length > HIGHLIGHT_LIMIT.TextMax) {
      problems.push(`text must be between 1 and ${HIGHLIGHT_LIMIT.TextMax} characters`);
    }
    if (note !== undefined && note !== null) {
      if (typeof note !== 'string' || CONTROL_CHARACTERS.test(note)) {
        problems.push('note is not valid');
      } else if (note.trim().length > HIGHLIGHT_LIMIT.NoteMax) {
        problems.push(
          `note must be shorter than or equal to ${HIGHLIGHT_LIMIT.NoteMax} characters`,
        );
      }
    }
    return problems;
  }

  private hasLink(linkId: string): boolean {
    return this.library.links.some((link) => link.id === linkId);
  }

  private canonical(linkId: string): ReaderText | null {
    if (!this.texts.has(linkId)) {
      const link = this.library.links.find((item) => item.id === linkId);
      const article = link ? mockReaderArticle(link) : null;
      this.texts.set(linkId, article ? readerArticleText(article) : null);
    }
    return this.texts.get(linkId) ?? null;
  }

  /** The stored items of a link; the first readable link starts with its orphan. */
  private itemsOf(linkId: string): Highlight[] {
    let items = this.byLink.get(linkId);
    if (!items) {
      items = this.isDemoLink(linkId) ? [this.orphan(linkId)] : [];
      this.byLink.set(linkId, items);
    }
    return items;
  }

  private isDemoLink(linkId: string): boolean {
    const first = this.library.links.find((link) => this.canonical(link.id) !== null);
    return first?.id === linkId;
  }

  private orphan(linkId: string): Highlight {
    const at = this.library.links.find((link) => link.id === linkId)?.createdAt;
    const created = at ?? new Date(0).toISOString();
    return {
      id: newId(),
      linkId,
      text: ORPHAN_TEXT,
      note: ORPHAN_NOTE,
      origin: HIGHLIGHT_ORIGIN.Own,
      fromName: null,
      anchored: false,
      startOffset: 0,
      endOffset: ORPHAN_TEXT.length,
      blockNumber: null,
      createdAt: created,
      updatedAt: created,
    };
  }

  /** Reading order, orphaned ones last (like `GET /api/links/:id/highlights`). */
  private sorted(linkId: string): Highlight[] {
    return this.itemsOf(linkId).toSorted((a, b) =>
      a.anchored === b.anchored ? a.startOffset - b.startOffset : a.anchored ? -1 : 1,
    );
  }

  private find(id: string): Highlight | undefined {
    for (const link of this.library.links) {
      const found = this.itemsOf(link.id).find((item) => item.id === id);
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  private replace(updated: Highlight): void {
    this.byLink.set(
      updated.linkId,
      this.itemsOf(updated.linkId).map((item) => (item.id === updated.id ? updated : item)),
    );
  }
}
