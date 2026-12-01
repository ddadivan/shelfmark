import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { MIGRATIONS_DIR, migrationFiles } from '../../test-utils/migration-files';
import { PGLITE_EXTENSIONS } from '../../test-utils/pglite-template';

const MIGRATION = '20270102120000_ai_default_on';

interface Row {
  email: string;
  enabled: boolean;
}

describe('migration 20270102120000_ai_default_on (AI on by default, ADR 0063 section 7)', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await PGlite.create({ extensions: PGLITE_EXTENSIONS });
    // Every migration before this one: the database as it was when the rule runs.
    for (const file of migrationFiles()) {
      if (file.includes(MIGRATION)) break;
      await db.exec(readFileSync(file, 'utf8'));
    }
  });

  afterAll(async () => {
    await db.close();
  });

  const user = async (email: string): Promise<string> => {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO users (id, name, email, email_verified, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, true, now(), now()) RETURNING id`,
      [email, email],
    );
    return rows[0].id;
  };

  const settings = async (
    email: string,
    columns: { enabled: boolean; enabledAt?: string; announcementSeenAt?: string },
  ): Promise<void> => {
    const id = await user(email);
    await db.query(
      `INSERT INTO ai_settings (user_id, enabled, enabled_at, announcement_seen_at, updated_at)
       VALUES ($1, $2, $3, $4, now())`,
      [id, columns.enabled, columns.enabledAt ?? null, columns.announcementSeenAt ?? null],
    );
  };

  /** Whether the announcement is marked seen, by email. */
  const announcements = async (): Promise<Record<string, boolean>> => {
    const { rows } = await db.query<{ email: string; seen: boolean }>(
      `SELECT u.email, s.announcement_seen_at IS NOT NULL AS seen
       FROM ai_settings s JOIN users u ON u.id = s.user_id`,
    );
    return Object.fromEntries(rows.map((row) => [row.email, row.seen]));
  };

  const read = async (): Promise<Record<string, boolean>> => {
    const { rows } = await db.query<Row>(
      `SELECT u.email, s.enabled FROM ai_settings s JOIN users u ON u.id = s.user_id`,
    );
    return Object.fromEntries(rows.map((row) => [row.email, row.enabled]));
  };

  it('switches on every row never turned on and off, and clears its announcement', async () => {
    const now = '2026-11-01T10:00:00Z';
    await settings('never@example.test', { enabled: false });
    await settings('turned-off@example.test', { enabled: false, enabledAt: now });
    await settings('declined@example.test', { enabled: false, announcementSeenAt: now });
    await settings('turned-off-after-announcement@example.test', {
      enabled: false,
      enabledAt: now,
      announcementSeenAt: now,
    });
    await settings('on@example.test', { enabled: true, enabledAt: now, announcementSeenAt: now });
    // Turned off on purpose by the settings PATCH on a fresh row (no `enabled_at`).
    await settings('explicit-off@example.test', { enabled: false });
    const withoutRow = await user('no-row@example.test');

    // The column first, then the rule: `disabled_at` is set on one row in between (an explicit off
    // made after the column exists), like the settings PATCH does.
    const sql = readFileSync(join(MIGRATIONS_DIR, MIGRATION, 'migration.sql'), 'utf8');
    const rule = sql.indexOf('UPDATE "ai_settings"');
    await db.exec(sql.slice(0, rule));
    await db.query(
      `UPDATE ai_settings SET disabled_at = now()
       WHERE user_id = (SELECT id FROM users WHERE email = 'explicit-off@example.test')`,
    );
    await db.exec(sql.slice(rule));

    expect(await read()).toEqual({
      'never@example.test': true,
      'turned-off@example.test': false,
      // Saw the announcement and did not turn AI on: switched on too (option B).
      'declined@example.test': true,
      'turned-off-after-announcement@example.test': false,
      'on@example.test': true,
      'explicit-off@example.test': false,
    });
    // The switched-on rows see the new informational notice once; every other row keeps its flag.
    expect(await announcements()).toEqual({
      'never@example.test': false,
      'turned-off@example.test': false,
      'declined@example.test': false,
      'turned-off-after-announcement@example.test': true,
      'on@example.test': true,
      'explicit-off@example.test': false,
    });
    // A user without a row gets none from the migration: the service reads it as on.
    const { rows } = await db.query(`SELECT 1 FROM ai_settings WHERE user_id = $1`, [withoutRow]);
    expect(rows).toHaveLength(0);
  });

  it('keeps the column default false: a row an old deploy creates never turns AI on', async () => {
    const id = await user('later@example.test');
    await db.query(`INSERT INTO ai_settings (user_id, updated_at) VALUES ($1, now())`, [id]);
    expect((await read())['later@example.test']).toBe(false);
  });
});
