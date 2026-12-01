import { Service } from '@angular/core';
import {
  ARTICLE_ASK_ENDPOINT,
  type ArticleAskEvent,
  type ArticleAskRequest,
} from '@shelfmark/contracts';
import type { Observable } from 'rxjs';
import { fetchSseEvents } from '../../../ai/http/fetch-sse-events';
import { createSseParser } from '../../../ai/utils/parse-sse';
import type { ArticleAskApi } from '../models/article-ask-api.interface';
import { toArticleAskEvent } from '../utils/to-article-ask-event';

/**
 * `ArticleAskApi` over `ARTICLE_ASK_ENDPOINT`: the SSE answer is read with `fetch` and a stream
 * reader (`fetchSseEvents`), so the question and the earlier turns stay out of the URL and
 * unsubscribing aborts the request. Failures reach the store, which words them in the chat, so
 * none shows the global error toast.
 */
@Service()
export class HttpArticleAskApi implements ArticleAskApi {
  ask(linkId: string, request: ArticleAskRequest): Observable<ArticleAskEvent> {
    return fetchSseEvents(
      ARTICLE_ASK_ENDPOINT.Ask.replace(':id', encodeURIComponent(linkId)),
      request,
      () => createSseParser(toArticleAskEvent),
    );
  }
}
