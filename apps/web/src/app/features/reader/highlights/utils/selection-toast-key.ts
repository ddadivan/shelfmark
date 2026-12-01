import { SELECTION_FAILURE } from '../models/selection-failure.const';
import type { SelectionFailure } from '../models/selection-failure.type';

/** The translation key of the toast for a selection that cannot be highlighted. */
export function selectToastKey(reason: SelectionFailure): string {
  switch (reason) {
    case SELECTION_FAILURE.Overlap:
      return 'highlights.select.overlap';
    case SELECTION_FAILURE.TooLong:
      return 'highlights.select.tooLong';
    case SELECTION_FAILURE.Empty:
      return 'highlights.select.empty';
    default:
      return 'highlights.error.stale';
  }
}
