import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { PublicHighlightsResponse, SaveSharedHighlightsResponse } from '@shelfmark/contracts';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api-base-url';
import { skipErrorToast } from '../../../core/api/skip-error-toast';
import type { SharedHighlightsApi } from '../models/shared-highlights-api.interface';

/** `SharedHighlightsApi` over `/api/public/highlights/:token` and `/api/shared-highlights/:token/save`. */
@Service()
export class HttpSharedHighlightsApi implements SharedHighlightsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  page(token: string): Observable<PublicHighlightsResponse> {
    return this.http.get<PublicHighlightsResponse>(
      `${this.base}/public/highlights/${encodeURIComponent(token)}`,
      { context: skipErrorToast() },
    );
  }

  save(token: string): Observable<SaveSharedHighlightsResponse> {
    return this.http.post<SaveSharedHighlightsResponse>(
      `${this.base}/shared-highlights/${encodeURIComponent(token)}/save`,
      null,
      { context: skipErrorToast() },
    );
  }
}
