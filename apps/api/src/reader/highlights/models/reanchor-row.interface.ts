/** A highlight row as read for re-anchoring (`FOR UPDATE`). */
export interface ReanchorRow {
  id: string;
  text: string;
  prefix: string;
  suffix: string;
  startOffset: number;
  endOffset: number;
  textHash: string;
  anchored: boolean;
  origin: string;
  createdAt: Date;
}
