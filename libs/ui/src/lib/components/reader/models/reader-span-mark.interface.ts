/** The highlight a piece of text belongs to (`ReaderMarkedSpan.mark`). */
export interface ReaderSpanMark {
  readonly id: string;
  readonly note: boolean;
  readonly active: boolean;
}
