import { HIGHLIGHT_ERROR_MESSAGE } from '@shelfmark/contracts';
import { hasApiMessage } from '../../../../core/api/api-error';

/** The translation key of the toast for a failed highlight request (by the API's message). */
export function highlightErrorKey(error: unknown): string {
  if (hasApiMessage(error, HIGHLIGHT_ERROR_MESSAGE.Stale)) return 'highlights.error.stale';
  if (hasApiMessage(error, HIGHLIGHT_ERROR_MESSAGE.Overlap)) return 'highlights.error.overlap';
  if (hasApiMessage(error, HIGHLIGHT_ERROR_MESSAGE.NoCopy)) return 'highlights.error.noCopy';
  if (
    hasApiMessage(error, HIGHLIGHT_ERROR_MESSAGE.PerLink) ||
    hasApiMessage(error, HIGHLIGHT_ERROR_MESSAGE.PerUser)
  ) {
    return 'highlights.error.limit';
  }
  return 'highlights.error.failed';
}
