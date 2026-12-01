/**
 * A passage copied from a shared page into the recipient's library: the sender's selector fields as
 * stored, the sender's note only when the share showed notes, and the sender's first name only when
 * it showed the name.
 */
export interface ReceivedHighlightInput {
  text: string;
  prefix: string;
  suffix: string;
  startOffset: number;
  endOffset: number;
  textHash: string;
  note: string | null;
  fromName: string | null;
}
