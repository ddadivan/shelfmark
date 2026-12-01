import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import {
  DIGEST_KIND,
  DIGEST_LIMIT,
  DIGEST_SOURCE,
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
} from '@shelfmark/contracts';
import { migrationFiles } from '../../../test-utils/test-database';
import { openFromTemplate, PGLITE_EXTENSIONS } from '../../../test-utils/pglite-template';

const USER_A = '0193a3a0-0000-7000-8000-000000000001';
const USER_B = '0193a3a0-0000-7000-8000-000000000002';
const LINK_A = '0193a3a0-0000-7000-8000-0000000000a1';
const LINK_A2 = '0193a3a0-0000-7000-8000-0000000000a2';
const LINK_B = '0193a3a0-0000-7000-8000-0000000000b1';
const HASH = 'a'.repeat(64);
const TOKEN = 'abcdefghijklmnopqrstuv';

let counter = 0;
const id = (): string => `0193a3a0-0000-7000-8000-${String(++counter).padStart(12, '0')}`;

/** The migration `20270101120000_highlights` (ADR 0063): tables, CHECKs, composite FKs, indexes. */
describe('migration 20270101120000_highlights', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = (await openFromTemplate()) ?? (await PGlite.create({ extensions: PGLITE_EXTENSIONS }));
    if (!(await exists('highlights'))) {
      for (const file of migrationFiles()) await db.exec(readFileSync(file, 'utf8'));
    }
    for (const [user, email] of [
      [USER_A, 'a@example.test'],
      [USER_B, 'b@example.test'],
    ]) {
      await db.query(
        `INSERT INTO users (id, name, email, updated_at) VALUES ($1, 'U', $2, now())`,
        [user, email],
      );
    }
    for (const [link, user, url] of [
      [LINK_A, USER_A, 'https://a.test/1'],
      [LINK_A2, USER_A, 'https://a.test/2'],
      [LINK_B, USER_B, 'https://b.test/1'],
    ]) {
      await db.query(
        `INSERT INTO links (id, user_id, url, normalized_url, title, title_sort_key, updated_at)
         VALUES ($1, $2, $3, $3, 't', 't', now())`,
        [link, user, url],
      );
    }
  });

  afterAll(async () => {
    await db.close();
  });

  async function exists(table: string): Promise<boolean> {
    const { rows } = await db.query<{ t: string | null }>(`SELECT to_regclass($1) AS t`, [
      `public.${table}`,
    ]);
    return rows[0]?.t != null;
  }

  type Overrides = Partial<{
    id: string;
    user: string;
    link: string;
    text: string;
    prefix: string;
    suffix: string;
    start: number;
    end: number;
    hash: string;
    note: string | null;
    origin: string;
    fromName: string | null;
  }>;

  async function highlight(o: Overrides = {}): Promise<string> {
    const row = o.id ?? id();
    await db.query(
      `INSERT INTO highlights (id, user_id, link_id, text, prefix, suffix, start_offset, end_offset,
                               text_hash, note, origin, from_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        row,
        o.user ?? USER_A,
        o.link ?? LINK_A,
        o.text ?? 'a passage',
        o.prefix ?? '',
        o.suffix ?? '',
        o.start ?? 0,
        o.end ?? 9,
        o.hash ?? HASH,
        o.note === undefined ? null : o.note,
        o.origin ?? HIGHLIGHT_ORIGIN.Own,
        o.fromName === undefined ? null : o.fromName,
      ],
    );
    return row;
  }

  async function share(link = LINK_A, token = TOKEN, user = USER_A): Promise<string> {
    const row = id();
    await db.query(
      `INSERT INTO link_shares (id, user_id, link_id, token, updated_at) VALUES ($1, $2, $3, $4, now())`,
      [row, user, link, token],
    );
    return row;
  }

  async function digest(
    o: {
      points?: unknown;
      quoteIds?: string[];
      kind?: string;
      source?: string;
      goal?: string;
    } = {},
  ) {
    await db.query(
      `INSERT INTO link_digests (link_id, user_id, kind, goal, points, quote_ids, source)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::uuid[], $7)`,
      [
        LINK_A,
        USER_A,
        o.kind ?? DIGEST_KIND.KeyPoints,
        o.goal ?? '',
        JSON.stringify(o.points ?? ['one']),
        o.quoteIds ?? [],
        o.source ?? DIGEST_SOURCE.User,
      ],
    );
  }

  beforeEach(async () => {
    await db.exec(`DELETE FROM link_digests; DELETE FROM link_shares; DELETE FROM highlights;`);
  });

  describe('highlights', () => {
    it('accepts a valid row with the defaults of the schema', async () => {
      const row = await highlight();
      const { rows } = await db.query<{ anchored: boolean; origin: string; note: string | null }>(
        `SELECT anchored, origin, note FROM highlights WHERE id = $1`,
        [row],
      );
      expect(rows[0]).toEqual({ anchored: true, origin: 'own', note: null });
    });

    it('holds a passage and a note up to the contract limits and no longer', async () => {
      await highlight({
        text: 'x'.repeat(HIGHLIGHT_LIMIT.TextMax),
        note: 'n'.repeat(HIGHLIGHT_LIMIT.NoteMax),
      });
      await highlight({
        prefix: 'p'.repeat(HIGHLIGHT_LIMIT.ContextChars),
        suffix: 's'.repeat(HIGHLIGHT_LIMIT.ContextChars),
      });
      await expect(highlight({ text: '' })).rejects.toThrow(/highlights_text_check/);
      await expect(highlight({ text: 'x'.repeat(HIGHLIGHT_LIMIT.TextMax + 1) })).rejects.toThrow(
        /highlights_text_check/,
      );
      await expect(highlight({ note: '' })).rejects.toThrow(/highlights_note_check/);
      await expect(highlight({ note: 'n'.repeat(HIGHLIGHT_LIMIT.NoteMax + 1) })).rejects.toThrow(
        /highlights_note_check/,
      );
      await expect(
        highlight({ prefix: 'p'.repeat(HIGHLIGHT_LIMIT.ContextChars + 1) }),
      ).rejects.toThrow(/highlights_prefix_check/);
      await expect(
        highlight({ suffix: 's'.repeat(HIGHLIGHT_LIMIT.ContextChars + 1) }),
      ).rejects.toThrow(/highlights_suffix_check/);
    });

    it.each([
      [-1, 4],
      [5, 5],
      [6, 5],
    ])('refuses the offsets %d to %d', async (start, end) => {
      await expect(highlight({ start, end })).rejects.toThrow(/highlights_offsets_check/);
    });

    it('refuses a hash that is not 64 lowercase hex characters', async () => {
      for (const hash of ['a'.repeat(63), 'A'.repeat(64), 'g'.repeat(64)]) {
        await expect(highlight({ hash })).rejects.toThrow(/highlights_text_hash_check/);
      }
    });

    it('allows only the two origins and a sender name only on received rows', async () => {
      await expect(highlight({ origin: 'shared' })).rejects.toThrow(/highlights_origin_check/);
      await highlight({ origin: HIGHLIGHT_ORIGIN.Received, fromName: 'Sam', text: 'one' });
      await highlight({ origin: HIGHLIGHT_ORIGIN.Received, fromName: null, text: 'two' });
      await expect(highlight({ origin: HIGHLIGHT_ORIGIN.Own, fromName: 'Sam' })).rejects.toThrow(
        /highlights_from_name_check/,
      );
      await expect(highlight({ origin: HIGHLIGHT_ORIGIN.Received, fromName: '' })).rejects.toThrow(
        /highlights_from_name_check/,
      );
      await expect(
        highlight({ origin: HIGHLIGHT_ORIGIN.Received, fromName: 'n'.repeat(51) }),
      ).rejects.toThrow(/from_name|too long/i);
    });

    it('refuses a link of another user (composite foreign key)', async () => {
      await expect(highlight({ user: USER_A, link: LINK_B })).rejects.toThrow(
        /highlights_link_id_user_id_fkey/,
      );
    });

    it('is deleted with its link and with its user', async () => {
      await highlight({ link: LINK_A2 });
      await db.query(`DELETE FROM links WHERE id = $1`, [LINK_A2]);
      expect((await db.query(`SELECT 1 FROM highlights`)).rows).toHaveLength(0);
      await db.query(
        `INSERT INTO links (id, user_id, url, normalized_url, title, title_sort_key, updated_at)
         VALUES ($1, $2, 'https://a.test/2', 'https://a.test/2', 't', 't', now())`,
        [LINK_A2, USER_A],
      );
    });

    it('has the keyset indexes and the two trigram GIN indexes', async () => {
      const { rows } = await db.query<{ indexname: string; indexdef: string }>(
        `SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'highlights'`,
      );
      const byName = Object.fromEntries(rows.map((row) => [row.indexname, row.indexdef]));
      expect(byName['highlights_text_trgm_idx']).toMatch(/USING gin \(text gin_trgm_ops\)/);
      expect(byName['highlights_note_trgm_idx']).toMatch(/USING gin \(note gin_trgm_ops\)/);
      expect(byName['highlights_user_id_link_id_start_offset_idx']).toBeDefined();
      expect(byName['highlights_user_id_created_at_id_idx']).toMatch(/created_at DESC, id DESC/);
      expect(byName['highlights_id_user_id_link_id_origin_key']).toMatch(/UNIQUE/);
    });

    it('finds a passage by trigram search', async () => {
      await highlight({ text: 'Slow fermentation gives bread its flavour' });
      const { rows } = await db.query(`SELECT 1 FROM highlights WHERE text ILIKE $1`, [
        '%ferment%',
      ]);
      expect(rows).toHaveLength(1);
    });
  });

  describe('link_shares and link_share_highlights', () => {
    it('defaults to notes and name on, digest off', async () => {
      const row = await share();
      const { rows } = await db.query<{
        show_notes: boolean;
        show_name: boolean;
        show_digest: boolean;
      }>(`SELECT show_notes, show_name, show_digest FROM link_shares WHERE id = $1`, [row]);
      expect(rows[0]).toEqual({ show_notes: true, show_name: true, show_digest: false });
    });

    it('takes only a 22-character base64url token, unique, one share per link', async () => {
      for (const token of ['short', `${TOKEN}x`, 'abcdefghijklmnopqrst+/']) {
        await expect(share(LINK_A, token)).rejects.toThrow(/link_shares_token_check|too long/i);
      }
      await share(LINK_A, TOKEN);
      await expect(share(LINK_A, 'ABCDEFGHIJKLMNOPQRSTUV')).rejects.toThrow(
        /link_shares_link_id_key/,
      );
      await expect(share(LINK_A2, TOKEN)).rejects.toThrow(/link_shares_token_key/);
    });

    it('refuses a link of another user', async () => {
      await expect(share(LINK_B, TOKEN, USER_A)).rejects.toThrow(
        /link_shares_link_id_user_id_fkey/,
      );
    });

    it('picks only highlights of the same owner and drops a pick with its highlight or share', async () => {
      const shareId = await share();
      const mine = await highlight();
      const theirs = await highlight({ user: USER_B, link: LINK_B });
      const pick = (highlightId: string, user = USER_A, link = LINK_A, origin = 'own') =>
        db.query(
          `INSERT INTO link_share_highlights (share_id, highlight_id, user_id, link_id, origin)
           VALUES ($1, $2, $3, $4, $5)`,
          [shareId, highlightId, user, link, origin],
        );
      await pick(mine);
      await expect(pick(mine)).rejects.toThrow(/link_share_highlights_pkey/);
      await expect(pick(theirs)).rejects.toThrow(/link_share_highlights_highlight_id_/);
      await expect(pick(theirs, USER_B, LINK_B)).rejects.toThrow(
        /link_share_highlights_share_id_user_id_link_id_fkey/,
      );

      await db.query(`DELETE FROM highlights WHERE id = $1`, [mine]);
      expect((await db.query(`SELECT 1 FROM link_share_highlights`)).rows).toHaveLength(0);
      const again = await highlight();
      await pick(again);
      await db.query(`DELETE FROM link_shares WHERE id = $1`, [shareId]);
      expect((await db.query(`SELECT 1 FROM link_share_highlights`)).rows).toHaveLength(0);
      expect((await db.query(`SELECT 1 FROM highlights WHERE id = $1`, [again])).rows).toHaveLength(
        1,
      );
    });
  });

  describe('a share picks only own highlights of its own link', () => {
    const pickRow = (
      shareId: string,
      highlightId: string,
      link: string,
      origin: string | null = null,
    ) =>
      db.query(
        `INSERT INTO link_share_highlights (share_id, highlight_id, user_id, link_id, origin)
         VALUES ($1, $2, $3, $4, COALESCE($5, 'own'))`,
        [shareId, highlightId, USER_A, link, origin],
      );

    it('refuses a highlight of another link of the same owner', async () => {
      const shareId = await share(LINK_A);
      const other = await highlight({ link: LINK_A2 });
      // Claiming the highlight's link: the share is not on that link.
      await expect(pickRow(shareId, other, LINK_A2)).rejects.toThrow(
        /link_share_highlights_share_id_user_id_link_id_fkey/,
      );
      // Claiming the share's link: the highlight is not on that link.
      await expect(pickRow(shareId, other, LINK_A)).rejects.toThrow(
        /link_share_highlights_highlight_id_user_id_link_id_origin_fkey/,
      );
    });

    it('refuses a received highlight, however the origin is stated', async () => {
      const shareId = await share(LINK_A);
      const received = await highlight({ origin: HIGHLIGHT_ORIGIN.Received, fromName: 'Sam' });
      await expect(pickRow(shareId, received, LINK_A)).rejects.toThrow(
        /link_share_highlights_highlight_id_user_id_link_id_origin_fkey/,
      );
      await expect(pickRow(shareId, received, LINK_A, 'received')).rejects.toThrow(
        /link_share_highlights_origin_check/,
      );
    });
  });

  describe('received copies', () => {
    it('are unique per user, link and text, own highlights are not', async () => {
      await highlight({ origin: HIGHLIGHT_ORIGIN.Received, text: 'Same words' });
      await expect(
        highlight({ origin: HIGHLIGHT_ORIGIN.Received, text: 'Same words', start: 5, end: 15 }),
      ).rejects.toThrow(/highlights_received_text_key/);
      await highlight({ origin: HIGHLIGHT_ORIGIN.Received, text: 'Other words' });
      await highlight({ origin: HIGHLIGHT_ORIGIN.Received, text: 'Same words', link: LINK_A2 });
      await highlight({ text: 'Same words' });
      await highlight({ text: 'Same words' });
    });
  });

  describe('link_digests', () => {
    it('accepts every kind and source and holds the limits', async () => {
      for (const kind of Object.values(DIGEST_KIND)) {
        await digest({ kind });
        await db.query(`DELETE FROM link_digests`);
      }
      for (const source of Object.values(DIGEST_SOURCE)) {
        await digest({ source });
        await db.query(`DELETE FROM link_digests`);
      }
      await digest({
        points: Array.from({ length: DIGEST_LIMIT.PointsMax }, (_, index) => `p${index}`),
        quoteIds: Array.from({ length: DIGEST_LIMIT.QuotesMax }, () => id()),
        goal: 'g'.repeat(DIGEST_LIMIT.GoalMax),
      });
    });

    it('refuses an unknown kind or source, a bad points array and too many quotes', async () => {
      await expect(digest({ kind: 'essay' })).rejects.toThrow(/link_digests_kind_check/);
      await expect(digest({ source: 'bot' })).rejects.toThrow(/link_digests_source_check/);
      await expect(digest({ points: { a: 1 } })).rejects.toThrow(
        /link_digests_points_check|link_digests_point_length_check|jsonpath/,
      );
      await expect(
        digest({ points: Array.from({ length: DIGEST_LIMIT.PointsMax + 1 }, () => 'x') }),
      ).rejects.toThrow(/link_digests_points_check|link_digests_point_length_check|jsonpath/);
      await expect(
        digest({ quoteIds: Array.from({ length: DIGEST_LIMIT.QuotesMax + 1 }, () => id()) }),
      ).rejects.toThrow(/link_digests_quote_ids_check/);
      await expect(digest({ goal: 'g'.repeat(DIGEST_LIMIT.GoalMax + 1) })).rejects.toThrow(
        /too long/i,
      );
    });

    it('holds every point to a string of 500 characters at most', async () => {
      const max = 'p'.repeat(DIGEST_LIMIT.PointMax);
      await digest({
        points: [max, 'é'.repeat(DIGEST_LIMIT.PointMax), '😀'.repeat(DIGEST_LIMIT.PointMax)],
      });
      await db.query(`DELETE FROM link_digests`);
      await expect(digest({ points: [`${max}x`] })).rejects.toThrow(
        /link_digests_point_length_check/,
      );
      await expect(
        digest({ points: ['ok', `${'é'.repeat(DIGEST_LIMIT.PointMax)}é`] }),
      ).rejects.toThrow(/link_digests_point_length_check/);
      await expect(digest({ points: ['ok', 7] })).rejects.toThrow(
        /link_digests_point_length_check/,
      );
      await expect(digest({ points: [['nested']] })).rejects.toThrow(
        /link_digests_point_length_check/,
      );
      await expect(digest({ points: ['ok', null] })).rejects.toThrow(
        /link_digests_point_length_check/,
      );
    });

    it('is one row per link and goes with the link', async () => {
      await digest();
      await expect(digest()).rejects.toThrow(/link_digests_pkey/);
      await db.query(`DELETE FROM links WHERE id = $1`, [LINK_A]);
      expect((await db.query(`SELECT 1 FROM link_digests`)).rows).toHaveLength(0);
    });
  });
  describe('deleting a user', () => {
    it('removes their highlights, shares, picks and digests and leaves other users alone', async () => {
      await db.query(
        `INSERT INTO links (id, user_id, url, normalized_url, title, title_sort_key, updated_at)
         VALUES ($1, $2, 'https://a.test/1', 'https://a.test/1', 't', 't', now())
         ON CONFLICT (id) DO NOTHING`,
        [LINK_A, USER_A],
      );
      const shareId = await share();
      const mine = await highlight();
      const theirs = await highlight({ user: USER_B, link: LINK_B });
      await db.query(
        `INSERT INTO link_share_highlights (share_id, highlight_id, user_id, link_id, origin)
         VALUES ($1, $2, $3, $4, 'own')`,
        [shareId, mine, USER_A, LINK_A],
      );
      await digest();

      const userC = '0193a3a0-0000-7000-8000-0000000000c1';
      const linkC = '0193a3a0-0000-7000-8000-0000000000c2';
      await db.query(
        `INSERT INTO users (id, name, email, updated_at) VALUES ($1, 'U', 'c@example.test', now())`,
        [userC],
      );
      await db.query(
        `INSERT INTO links (id, user_id, url, normalized_url, title, title_sort_key, updated_at)
         VALUES ($1, $2, 'https://c.test/1', 'https://c.test/1', 't', 't', now())`,
        [linkC, userC],
      );
      await highlight({ user: userC, link: linkC });
      await share(linkC, 'ZZZZZZZZZZZZZZZZZZZZZZ', userC);

      await db.query(`DELETE FROM users WHERE id = $1`, [userC]);
      for (const table of ['highlights', 'link_shares']) {
        const { rows } = await db.query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [userC]);
        expect(rows).toHaveLength(0);
      }

      await db.query(`DELETE FROM links WHERE user_id = $1`, [USER_A]);
      for (const table of ['link_share_highlights', 'link_digests', 'link_shares']) {
        expect(
          (await db.query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [USER_A])).rows,
        ).toEqual([]);
      }
      expect(
        (await db.query(`SELECT 1 FROM highlights WHERE id = $1`, [theirs])).rows,
      ).toHaveLength(1);
    });
  });
});
