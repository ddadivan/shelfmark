/** What the Digest upsert returns (`RETURNING`). */
export interface LinkDigestWriteRow {
  kind: string;
  goal: string;
  points: unknown;
  source: string;
  updatedAt: Date;
}
