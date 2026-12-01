import { InjectionToken } from '@angular/core';
import type { ArticleAskApi } from './article-ask-api.interface';

/** No default: `provideLinksApi()` registers the implementation, specs provide their own. */
export const ARTICLE_ASK_API = new InjectionToken<ArticleAskApi>('ARTICLE_ASK_API');
