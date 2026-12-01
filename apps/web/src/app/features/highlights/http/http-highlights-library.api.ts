import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  HIGHLIGHT_ENDPOINT,
  HIGHLIGHT_SORT,
  type HighlightArticlesResponse,
  type HighlightListQuery,
  type HighlightListResponse,
  type HighlightRevisitResponse,
  type HighlightSummaryResponse,
} from '@shelfmark/contracts';
import type { Observable } from 'rxjs';
import { skipErrorToast } from '../../../core/api/skip-error-toast';
import type { HighlightsLibraryApi } from '../models/highlights-library-api.interface';

/**
 * `HighlightsLibraryApi` over `HIGHLIGHT_ENDPOINT`. Every group that shows highlights is
 * optional next to the page it sits on, so none of these shows the global error toast; each
 * caller keeps its own failed state.
 */
@Service()
export class HttpHighlightsLibraryApi implements HighlightsLibraryApi {
  private readonly http = inject(HttpClient);

  list(query: HighlightListQuery): Observable<HighlightListResponse> {
    return this.http.get<HighlightListResponse>(HIGHLIGHT_ENDPOINT.List, {
      params: this.params({ ...query, sort: HIGHLIGHT_SORT.Newest }),
      context: skipErrorToast(),
    });
  }

  articles(query: HighlightListQuery): Observable<HighlightArticlesResponse> {
    return this.http.get<HighlightArticlesResponse>(HIGHLIGHT_ENDPOINT.List, {
      params: this.params({ ...query, sort: HIGHLIGHT_SORT.Article }),
      context: skipErrorToast(),
    });
  }

  summary(): Observable<HighlightSummaryResponse> {
    return this.http.get<HighlightSummaryResponse>(HIGHLIGHT_ENDPOINT.Summary, {
      context: skipErrorToast(),
    });
  }

  revisit(exclude: readonly string[] = []): Observable<HighlightRevisitResponse> {
    let params = new HttpParams();
    for (const id of exclude) {
      params = params.append('exclude', id);
    }
    return this.http.get<HighlightRevisitResponse>(HIGHLIGHT_ENDPOINT.Revisit, {
      params,
      context: skipErrorToast(),
    });
  }

  /** The query as URL parameters: only what is set, `q` left out when blank. */
  private params(query: HighlightListQuery): HttpParams {
    let params = new HttpParams();
    if (query.q !== undefined && query.q.trim() !== '') {
      params = params.set('q', query.q.trim());
    }
    if (query.sort !== undefined) {
      params = params.set('sort', query.sort);
    }
    if (query.cursor !== undefined) {
      params = params.set('cursor', query.cursor);
    }
    if (query.limit !== undefined) {
      params = params.set('limit', String(query.limit));
    }
    return params;
  }
}
