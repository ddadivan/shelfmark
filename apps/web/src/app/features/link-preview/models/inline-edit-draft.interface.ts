import type { LinkResponse } from '@shelfmark/contracts';

/** Text typed into the details panel and not saved yet (a blur saves it, `flush()` sends it). */
export interface InlineEditDraft {
  link: LinkResponse;
  title?: string;
  note?: string;
}
