import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  DIGEST_ENDPOINT,
  type DraftDigestRequest,
  type DraftDigestResponse,
  type LinkDigest,
  type PutLinkDigestRequest,
} from '@shelfmark/contracts';
import type { Observable } from 'rxjs';
import { skipErrorToast } from '../../../../core/api/skip-error-toast';
import type { DigestApi } from '../models/digest-api.interface';

/**
 * `DigestApi` over `DIGEST_ENDPOINT`. The store words every failure in the tab itself (a quiet
 * line for a draft, a toast with Retry for a save), so none of these shows the global error toast.
 */
@Service()
export class HttpDigestApi implements DigestApi {
  private readonly http = inject(HttpClient);

  get(linkId: string): Observable<LinkDigest | null> {
    return this.http.get<LinkDigest | null>(this.url(DIGEST_ENDPOINT.Digest, linkId), {
      context: skipErrorToast(),
    });
  }

  put(linkId: string, request: PutLinkDigestRequest): Observable<LinkDigest> {
    return this.http.put<LinkDigest>(this.url(DIGEST_ENDPOINT.Digest, linkId), request, {
      context: skipErrorToast(),
    });
  }

  remove(linkId: string): Observable<void> {
    return this.http.delete<void>(this.url(DIGEST_ENDPOINT.Digest, linkId), {
      context: skipErrorToast(),
    });
  }

  draft(linkId: string, request: DraftDigestRequest): Observable<DraftDigestResponse> {
    return this.http.post<DraftDigestResponse>(this.url(DIGEST_ENDPOINT.Draft, linkId), request, {
      context: skipErrorToast(),
    });
  }

  private url(endpoint: string, linkId: string): string {
    return endpoint.replace(':id', encodeURIComponent(linkId));
  }
}
