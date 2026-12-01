import type { HighlightArticleGroup } from './highlight-article-group.interface';

/** `GET /api/highlights` with `sort=article`: groups by article, a keyset page. */
export interface HighlightArticlesResponse {
  groups: HighlightArticleGroup[];
  nextCursor: string | null;
  /** Highlights matching the query across all pages. */
  total: number;
  /** Articles matching the query across all pages. */
  articles: number;
}
