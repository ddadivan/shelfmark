import { HttpStatusCode } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  AI_ERROR_MESSAGE,
  DIGEST_DRAFT_STATUS,
  DIGEST_KIND,
  DIGEST_LIMIT,
  DIGEST_SOURCE,
  LINK_ERROR_MESSAGE,
  readerArticleText,
  type DraftDigestRequest,
  type DraftDigestResponse,
  type LinkDigest,
  type LinkResponse,
  type PutLinkDigestRequest,
  type ReaderArticle,
} from '@shelfmark/contracts';
import { defer, delay, Observable, of, throwError } from 'rxjs';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { MockAiData } from '../../../ai/mock/mock-ai-data';
import { MOCK_AI_URL_MARKER } from '../../../ai/mock/models/mock-ai-url-marker.const';
import { MockLibraryData } from '../../../links/mock/mock-library-data';
import { MOCK_LATENCY_MS } from '../../../links/models/mock-latency.const';
import { MockAskLease } from '../../ask/mock/mock-ask-lease';
import { MockHighlightsApi } from '../../highlights/mock/mock-highlights.api';
import { mockReaderArticle } from '../../mock/mock-reader-article';
import type { DigestApi } from '../models/digest-api.interface';
import { DIGEST_CONFLICT_MESSAGE } from '../models/digest-conflict-message.const';
import { mockDigestPoints } from './mock-digest-draft';
import { MOCK_DIGEST } from './models/mock-digest.const';

/** A control character (C0 or DEL), which the API's DTO refuses. */
function hasControl(text: string): boolean {
  return [...text].some((char) => {
    const code = char.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
}

const KINDS: readonly string[] = Object.values(DIGEST_KIND);
const SOURCES: readonly string[] = Object.values(DIGEST_SOURCE);

/** The API's `PutLinkDigestDto` checks; the problems found. */
function problemsOf(request: PutLinkDigestRequest): string[] {
  const problems: string[] = [];
  if (!KINDS.includes(request.kind)) {
    problems.push('kind must be one of the allowed values');
  }
  if (
    typeof request.goal !== 'string' ||
    request.goal.length > DIGEST_LIMIT.GoalMax ||
    hasControl(request.goal)
  ) {
    problems.push('goal is invalid');
  }
  if (
    !Array.isArray(request.points) ||
    request.points.length > DIGEST_LIMIT.PointsMax ||
    request.points.some(
      (point) =>
        typeof point !== 'string' || point.length > DIGEST_LIMIT.PointMax || hasControl(point),
    )
  ) {
    problems.push('points are invalid');
  }
  if (
    !Array.isArray(request.quoteIds) ||
    request.quoteIds.length > DIGEST_LIMIT.QuotesMax ||
    new Set(request.quoteIds).size !== request.quoteIds.length
  ) {
    problems.push('quoteIds are invalid');
  }
  if (!SOURCES.includes(request.source)) {
    problems.push('source must be one of the allowed values');
  }
  return problems;
}

/**
 * MOCK (Shelf): the Digest of a link in memory (a reload forgets it), in step with the API of ADR
 * 0063: `GET` answers `null` without one, `PUT` trims the points and drops the blank ones (400
 * without a point), keeps the goal only for the `goal` kind and only the quotes that are still the
 * person's highlights of the link; `DELETE` is idempotent; an unknown link is a 404. The draft
 * follows the API's order: no saved text is a 409, AI or Ask off a 409, another question running a
 * 409, then `quota` (nothing counted), the model call and `ready` (one question counted) or
 * `failed` (given back). `ai-fail` / `ai-quota` in the goal, the address or the title are the
 * triggers.
 */
@Service()
export class MockDigestApi implements DigestApi {
  private readonly data = inject(MockAiData);
  private readonly library = inject(MockLibraryData);
  private readonly highlights = inject(MockHighlightsApi);
  private readonly lease = inject(MockAskLease);
  private readonly byLink = new Map<string, LinkDigest>();

  /** The stored Digest of a link without a request (the mock share page reads it live). */
  peek(linkId: string): LinkDigest | null {
    return this.byLink.get(linkId) ?? null;
  }

  get(linkId: string): Observable<LinkDigest | null> {
    return defer(() => {
      const missing = this.missing(linkId);
      if (missing) {
        return throwError(() => missing);
      }
      return of(this.live(this.byLink.get(linkId) ?? null, linkId));
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  put(linkId: string, request: PutLinkDigestRequest): Observable<LinkDigest> {
    return defer(() => {
      const missing = this.missing(linkId);
      if (missing) {
        return throwError(() => missing);
      }
      const problems = problemsOf(request);
      if (problems.length > 0) {
        return throwError(() => mockHttpError(HttpStatusCode.BadRequest, problems));
      }
      const points = request.points.map((point) => point.trim()).filter((point) => point !== '');
      if (points.length === 0) {
        return throwError(() => mockHttpError(HttpStatusCode.BadRequest, 'Add at least one point'));
      }
      const stored: LinkDigest = {
        kind: request.kind,
        goal: request.kind === DIGEST_KIND.Goal ? request.goal.replace(/\s+/gu, ' ').trim() : '',
        points,
        quoteIds: request.quoteIds,
        source: request.source,
        updatedAt: new Date().toISOString(),
      };
      this.byLink.set(linkId, stored);
      return of(this.live(stored, linkId) ?? stored);
    }).pipe(delay(MOCK_LATENCY_MS.Create));
  }

  remove(linkId: string): Observable<void> {
    return defer(() => {
      const missing = this.missing(linkId);
      if (missing) {
        return throwError(() => missing);
      }
      this.byLink.delete(linkId);
      return of(undefined);
    }).pipe(delay(MOCK_LATENCY_MS.List));
  }

  draft(linkId: string, request: DraftDigestRequest): Observable<DraftDigestResponse> {
    return defer(() => {
      const link = this.library.links.find((candidate) => candidate.id === linkId);
      if (!link) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.NotFound, LINK_ERROR_MESSAGE.NotFound),
        );
      }
      const goal =
        request.kind === DIGEST_KIND.Goal ? (request.goal ?? '').replace(/\s+/gu, ' ').trim() : '';
      if (!KINDS.includes(request.kind) || goal.length > DIGEST_LIMIT.GoalMax || hasControl(goal)) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.BadRequest, 'kind or goal is invalid'),
        );
      }
      if (request.kind === DIGEST_KIND.Goal && goal === '') {
        return throwError(() =>
          mockHttpError(HttpStatusCode.BadRequest, 'Say what you want from this article'),
        );
      }
      const article = mockReaderArticle(link);
      if (!article || readerArticleText(article, { hash: false }).text === '') {
        return throwError(() =>
          mockHttpError(HttpStatusCode.Conflict, DIGEST_CONFLICT_MESSAGE.NoCopy),
        );
      }
      const { settings } = this.data;
      if (!settings.enabled || !settings.ask) {
        return throwError(() => mockHttpError(HttpStatusCode.Conflict, AI_ERROR_MESSAGE.AiOff));
      }
      const release = this.lease.take();
      if (release === null) {
        return throwError(() =>
          mockHttpError(HttpStatusCode.Conflict, DIGEST_CONFLICT_MESSAGE.Busy),
        );
      }
      const triggers = `${goal} ${link.url} ${link.title}`.toLowerCase();
      if (
        triggers.includes(MOCK_AI_URL_MARKER.Quota) ||
        this.data.askAllowance().questionsLeft === 0
      ) {
        release();
        return of<DraftDigestResponse>({ status: DIGEST_DRAFT_STATUS.Quota }).pipe(
          delay(MOCK_LATENCY_MS.List),
        );
      }
      return this.written(
        request,
        goal,
        article,
        link,
        triggers.includes(MOCK_AI_URL_MARKER.Fail),
        release,
      );
    });
  }

  /** The model call: one question counted at the start, given back when it fails. */
  private written(
    request: DraftDigestRequest,
    goal: string,
    article: ReaderArticle,
    link: LinkResponse,
    fails: boolean,
    release: () => void,
  ): Observable<DraftDigestResponse> {
    return new Observable<DraftDigestResponse>((subscriber) => {
      this.data.countQuestion(1);
      const timer = setTimeout(() => {
        const points = fails ? [] : mockDigestPoints(request.kind, goal, article);
        if (points.length === 0) {
          this.data.countQuestion(-1);
          subscriber.next({ status: DIGEST_DRAFT_STATUS.Failed });
        } else {
          subscriber.next({
            status: DIGEST_DRAFT_STATUS.Ready,
            digest: {
              kind: request.kind,
              goal,
              points,
              quoteIds: [],
              source: DIGEST_SOURCE.Ai,
              updatedAt: new Date().toISOString(),
            },
          });
        }
        release();
        subscriber.complete();
      }, MOCK_DIGEST.DraftMs);
      return () => {
        clearTimeout(timer);
        release();
      };
    });
  }

  private missing(linkId: string): ReturnType<typeof mockHttpError> | null {
    return this.library.links.some((link) => link.id === linkId)
      ? null
      : mockHttpError(HttpStatusCode.NotFound, LINK_ERROR_MESSAGE.NotFound);
  }

  /** The Digest with the quotes that are still highlights of the link (filtered on every read). */
  private live(digest: LinkDigest | null, linkId: string): LinkDigest | null {
    if (digest === null) {
      return null;
    }
    const ids = this.highlights.idsOf(linkId);
    return { ...digest, quoteIds: digest.quoteIds.filter((id) => ids.has(id)) };
  }
}
