import { FOLDER_ERROR_MESSAGE, LINK_ERROR_MESSAGE, TAG_ERROR_MESSAGE } from '@shelfmark/contracts';

/** The refusal texts of the create path (`LinkCreateService` and what it calls) that the assistant may read. */
const KNOWN_REFUSALS: ReadonlySet<string> = new Set<string>([
  LINK_ERROR_MESSAGE.NotFound,
  LINK_ERROR_MESSAGE.LimitReached,
  LINK_ERROR_MESSAGE.DemoLimitReached,
  LINK_ERROR_MESSAGE.UrlTooLong,
  LINK_ERROR_MESSAGE.ChangedMeanwhile,
  FOLDER_ERROR_MESSAGE.NotFound,
  TAG_ERROR_MESSAGE.LimitReached,
  TAG_ERROR_MESSAGE.NameTooLong,
]);

/** Whether a 4xx message is one of ours; any other text (validation detail, library text) is never passed on. */
export function isKnownRefusalMessage(message: string): boolean {
  return KNOWN_REFUSALS.has(message);
}
