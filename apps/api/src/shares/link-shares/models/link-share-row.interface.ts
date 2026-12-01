/** The columns of a `link_shares` row the owner's response needs. */
export interface LinkShareRow {
  id: string;
  token: string;
  showNotes: boolean;
  showName: boolean;
  showDigest: boolean;
  updatedAt: Date;
}
