import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { LinkShareResponse, UpdateLinkShareRequest } from '@shelfmark/contracts';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../../core/api/api-base-url';
import { skipErrorToast } from '../../../../core/api/skip-error-toast';
import type { LinkShareApi } from '../models/link-share-api.interface';

/** `LinkShareApi` over `/api/links/:id/share`. The dialog says what failed, so no error toast. */
@Service()
export class HttpLinkShareApi implements LinkShareApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  get(linkId: string): Observable<LinkShareResponse> {
    return this.http.get<LinkShareResponse>(this.url(linkId), { context: skipErrorToast() });
  }

  put(linkId: string, request: UpdateLinkShareRequest): Observable<LinkShareResponse> {
    return this.http.put<LinkShareResponse>(this.url(linkId), request, {
      context: skipErrorToast(),
    });
  }

  stop(linkId: string): Observable<void> {
    return this.http.delete<void>(this.url(linkId), { context: skipErrorToast() });
  }

  private url(linkId: string): string {
    return `${this.base}/links/${encodeURIComponent(linkId)}/share`;
  }
}
