import type { CreateHighlightRequest } from '@shelfmark/contracts';
import type { SelectionFailure } from './selection-failure.type';

/** The result of `selectionToRange`: the request to send, or why there is none. */
export type SelectionMapping =
  | { ok: true; request: CreateHighlightRequest }
  | { ok: false; reason: SelectionFailure; overlapId: string | null };
