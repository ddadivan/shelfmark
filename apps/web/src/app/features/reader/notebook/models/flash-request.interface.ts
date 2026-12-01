/** Asks the Reader to scroll to a paragraph and flash it (`block` is `¶N`, 1-based); `serial` makes a repeat count. */
export interface FlashRequest {
  block: number;
  serial: number;
}
