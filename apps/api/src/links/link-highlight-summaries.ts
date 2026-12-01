import {
  HIGHLIGHT_LIMIT,
  type LinkHighlightSummary,
  type LinkResponse,
} from '@shelfmark/contracts';
import type { LinkDbClient } from './models/link-db-client.type';
import { toLinkResponse } from './to-link-response';
import type { LinkWithTags } from './models/link-with-tags.type';

interface SummaryRow {
  linkId: string;
  count: number;
  first: string | null;
}

/**
 * The highlight summaries of a page of links, in ONE grouped query (no N+1): per link the count of
 * the session user's highlights (own and received) and the first passage in reading order (anchored
 * ones by position, orphaned ones after), cut to `HIGHLIGHT_LIMIT.SummaryFirstMax` characters.
 * Always filtered by `userId`; a link without highlights has no entry. The `DISTINCT ON` sort
 * (`anchored DESC, start_offset`) runs in memory over the highlights of the page's links only: at
 * most page size times `HIGHLIGHT_LIMIT.PerLinkMax` rows, served by the `(user_id, link_id,
 * start_offset)` index.
 */
export async function loadHighlightSummaries(
  db: LinkDbClient,
  userId: string,
  linkIds: readonly string[],
): Promise<Map<string, LinkHighlightSummary>> {
  const ids = [...new Set(linkIds)];
  if (ids.length === 0) return new Map();
  const rows = await db.$queryRaw<SummaryRow[]>`
    SELECT DISTINCT ON (h."link_id")
      h."link_id"::text AS "linkId",
      (COUNT(*) OVER (PARTITION BY h."link_id"))::int AS "count",
      LEFT(h."text", ${HIGHLIGHT_LIMIT.SummaryFirstMax}::int) AS "first"
    FROM "highlights" h
    WHERE h."user_id" = ${userId}::uuid AND h."link_id" = ANY(${ids}::uuid[])
    ORDER BY h."link_id", h."anchored" DESC, h."start_offset" ASC, h."id" ASC
  `;
  return new Map(rows.map((row) => [row.linkId, { count: row.count, first: row.first }]));
}

/** Maps rows to the contract with their highlight summaries loaded in one query for the whole page. */
export async function mapLinksWithHighlights<Row extends { id: string }, Out>(
  db: LinkDbClient,
  userId: string,
  rows: readonly Row[],
  map: (row: Row, highlights: LinkHighlightSummary | null) => Out,
): Promise<Out[]> {
  const summaries = await loadHighlightSummaries(
    db,
    userId,
    rows.map((row) => row.id),
  );
  return rows.map((row) => map(row, summaries.get(row.id) ?? null));
}

/** The rows as contract links by id, their summaries loaded in one grouped query. */
export async function linkResponsesById(
  db: LinkDbClient,
  userId: string,
  rows: readonly LinkWithTags[],
): Promise<Map<string, LinkResponse>> {
  const cards = await mapLinksWithHighlights(db, userId, rows, toLinkResponse);
  return new Map(cards.map((card) => [card.id, card]));
}
