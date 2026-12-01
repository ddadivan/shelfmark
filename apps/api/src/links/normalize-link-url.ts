import { BadRequestException } from '@nestjs/common';
import { LINK_ERROR_MESSAGE, LINK_LIMIT, normalizeUrl } from '@shelfmark/contracts';

/** The normalized URL must fit its column; percent-encoding can make it longer than the input. */
export function normalizeLinkUrl(url: string): string {
  const normalized = normalizeUrl(url);
  if (normalized.length > LINK_LIMIT.UrlMax) {
    throw new BadRequestException(LINK_ERROR_MESSAGE.UrlTooLong);
  }
  return normalized;
}
