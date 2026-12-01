/**
 * Result of `resolveHighlightAnchor`. When `anchored` is `false` the passage is not in the copy
 * (orphaned) and the offsets are the stored ones, unchanged and not to be used for painting.
 */
export interface HighlightAnchorResult {
  anchored: boolean;
  startOffset: number;
  endOffset: number;
}
