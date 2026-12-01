/** The new anchor of one highlight after the copy of its link was written again. */
export interface ReanchorUpdate {
  id: string;
  anchored: boolean;
  startOffset: number;
  endOffset: number;
  prefix: string;
  suffix: string;
}
