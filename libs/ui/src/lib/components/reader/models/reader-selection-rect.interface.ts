/** The selection's bounding box in viewport px (`Range.getBoundingClientRect()`). */
export interface ReaderSelectionRect {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}
