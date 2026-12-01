import { PREVIEW_QUERY_PARAM } from '../../../models/preview-query-param.const';
import { HIGHLIGHT_QUERY_PARAM } from '../models/highlight-query-param.const';

/** The query parameters of "Open at this place": the link's preview and the highlight to scroll to. */
export function highlightOpenParams(linkId: string, highlightId: string): Record<string, string> {
  return { [PREVIEW_QUERY_PARAM]: linkId, [HIGHLIGHT_QUERY_PARAM]: highlightId };
}
