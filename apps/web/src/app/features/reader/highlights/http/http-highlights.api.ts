import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  HIGHLIGHT_ENDPOINT,
  type CreateHighlightRequest,
  type Highlight,
  type LinkHighlightsResponse,
  type UpdateHighlightRequest,
} from '@shelfmark/contracts';
import type { Observable } from 'rxjs';
import { skipErrorToast } from '../../../../core/api/skip-error-toast';
import type { HighlightsApi } from '../models/highlights-api.interface';

/**
 * `HighlightsApi` over `HIGHLIGHT_ENDPOINT`. The store turns a failure into its own toast (the
 * message depends on the status), so none of these show the global error toast.
 */
@Service()
export class HttpHighlightsApi implements HighlightsApi {
  private readonly http = inject(HttpClient);

  list(linkId: string): Observable<LinkHighlightsResponse> {
    return this.http.get<LinkHighlightsResponse>(this.linkUrl(linkId), {
      context: skipErrorToast(),
    });
  }

  create(linkId: string, request: CreateHighlightRequest): Observable<Highlight> {
    return this.http.post<Highlight>(this.linkUrl(linkId), request, {
      context: skipErrorToast(),
    });
  }

  update(id: string, request: UpdateHighlightRequest): Observable<Highlight> {
    return this.http.patch<Highlight>(this.highlightUrl(id), request, {
      context: skipErrorToast(),
    });
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(this.highlightUrl(id), { context: skipErrorToast() });
  }

  private linkUrl(linkId: string): string {
    return HIGHLIGHT_ENDPOINT.LinkHighlights.replace(':id', encodeURIComponent(linkId));
  }

  private highlightUrl(id: string): string {
    return HIGHLIGHT_ENDPOINT.Highlight.replace(':id', encodeURIComponent(id));
  }
}
