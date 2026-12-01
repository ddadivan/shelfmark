import { HIGHLIGHT_QUERY_PARAM } from '../models/highlight-query-param.const';

/** The highlight id of `?highlight=` in a router URL, or `null` when there is none. */
export function highlightIdOfUrl(url: string): string | null {
  const [beforeFragment = ''] = url.split('#');
  const start = beforeFragment.indexOf('?');
  if (start === -1) {
    return null;
  }
  const id = new URLSearchParams(beforeFragment.slice(start + 1)).get(HIGHLIGHT_QUERY_PARAM);
  return id === null || id.trim() === '' ? null : id;
}
