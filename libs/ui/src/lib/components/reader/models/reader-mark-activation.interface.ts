import type { ReaderSelectionRect } from './reader-selection-rect.interface';

/** A click on an existing mark: which highlight and where it is (for Edit note / Remove). */
export interface ReaderMarkActivation {
  readonly id: string;
  readonly rect: ReaderSelectionRect;
}
