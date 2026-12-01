import {
  SAVED_VIEW_SCOPE,
  SAVED_WITHIN_DAYS,
  type SavedViewQuery,
  searchTerms,
} from '@shelfmark/contracts';
import { Prisma } from '../generated/prisma/client';
import { escapeLike } from '../common/util/escape-like';
import type { LinkDbClient } from '../links/models/link-db-client.type';
import type { SavedViewCounts } from './models/saved-view-counts.interface';

/**
 * The SQL twin of `buildLinkWhere` for one view, over the alias `l` of `links`: the same scope,
 * kind, tag (AND, case-insensitive, escaped), search word (AND over title, note and URL, escaped),
 * saved within (days back from `now`, like `buildLinkWhere`) and favorites-only rules. Every value is a bound parameter. `null` for a query that can match nothing (a folder view
 * without a folder).
 */
export function viewCondition(
  userId: string,
  query: SavedViewQuery,
  now: Date = new Date(),
): Prisma.Sql | null {
  const parts: Prisma.Sql[] = [];
  if (query.scope === SAVED_VIEW_SCOPE.Unsorted) parts.push(Prisma.sql`l."folder_id" IS NULL`);
  if (query.scope === SAVED_VIEW_SCOPE.Favorites) parts.push(Prisma.sql`l."is_favorite"`);
  if (query.scope === SAVED_VIEW_SCOPE.Folder) {
    if (query.folderId === null) return null;
    parts.push(Prisma.sql`l."folder_id" = ${query.folderId}::uuid`);
  }
  if (query.kind !== null) parts.push(Prisma.sql`l."kind" = ${query.kind}`);
  if (query.favorite && query.scope !== SAVED_VIEW_SCOPE.Favorites) {
    parts.push(Prisma.sql`l."is_favorite"`);
  }
  if (query.hasHighlights) {
    parts.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "highlights" h WHERE h."link_id" = l."id" AND h."user_id" = ${userId}::uuid
    )`);
  }
  if (query.saved !== null) {
    const since = new Date(now.getTime() - SAVED_WITHIN_DAYS[query.saved] * 24 * 60 * 60 * 1000);
    parts.push(Prisma.sql`l."created_at" >= ${since}::timestamptz`);
  }
  for (const name of query.tags) {
    parts.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "link_tags" lt JOIN "tags" t ON t."id" = lt."tag_id"
      WHERE lt."link_id" = l."id" AND t."user_id" = ${userId}::uuid AND t."name" ILIKE ${escapeLike(name)}
    )`);
  }
  for (const term of searchTerms(query.q === '' ? undefined : query.q)) {
    const pattern = `%${escapeLike(term)}%`;
    parts.push(
      Prisma.sql`(l."title" ILIKE ${pattern} OR l."note" ILIKE ${pattern} OR l."url" ILIKE ${pattern})`,
    );
  }
  return parts.length === 0 ? Prisma.sql`TRUE` : Prisma.join(parts, ' AND ');
}

/**
 * Live link counts of every view plus the total, in one grouped query (`COUNT(*) FILTER`) over the
 * user's live links, narrowed to a feed (scope, folder, tags: #335) when one is given, so a view
 * counts what it adds inside that feed. `null` entries (views that cannot be applied) count 0 without SQL.
 */
export async function countViews(
  db: LinkDbClient,
  userId: string,
  queries: readonly (SavedViewQuery | null)[],
  feed?: SavedViewQuery,
  now: Date = new Date(),
): Promise<SavedViewCounts> {
  const feedCondition = feed === undefined ? Prisma.sql`TRUE` : viewCondition(userId, feed, now);
  if (feedCondition === null) {
    return { total: 0, counts: queries.map(() => 0) };
  }
  const conditions = queries.map((query) =>
    query === null ? null : viewCondition(userId, query, now),
  );
  const filters = conditions.map((condition) =>
    condition === null ? Prisma.sql`0` : Prisma.sql`(COUNT(*) FILTER (WHERE ${condition}))::int`,
  );
  const counts =
    filters.length === 0
      ? Prisma.sql`'{}'::int[]`
      : Prisma.sql`ARRAY[${Prisma.join(filters)}]::int[]`;
  const rows = await db.$queryRaw<{ total: number; counts: number[] }[]>`
    SELECT COUNT(*)::int AS "total", ${counts} AS "counts"
    FROM "links" l
    WHERE l."user_id" = ${userId}::uuid AND l."deleted_at" IS NULL AND (${feedCondition})
  `;
  const row = rows[0];
  return { total: row?.total ?? 0, counts: queries.map((_, index) => row?.counts[index] ?? 0) };
}
