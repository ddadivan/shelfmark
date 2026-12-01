/**
 * A keyset position in `GET /api/highlights`. `newest`: `k` is the `createdAt` (ISO) of the last
 * highlight and `id` its id. `article`: `k` is the `titleSortKey` of the last article and `id` its
 * link id.
 */
export interface HighlightCursor {
  v: number;
  s: string;
  k: string;
  id: string;
}
