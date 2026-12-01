/** Asks the Reader to scroll to an offset of the article text; `serial` makes a repeat count. */
export interface ScrollRequest {
  offset: number;
  serial: number;
}
