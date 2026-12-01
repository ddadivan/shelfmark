import type { AiDbClient } from '../models/ai-db-client.type';

/**
 * Makes sure the user has an `ai_settings` row for an account that never decided: `enabled` is
 * written as true explicitly (the column default is still false, see the migration). A missing row
 * reads as on, but the leases, the allowance and the backfill update the row in plain SQL, so the
 * row exists before any of them runs. Idempotent and race-safe; nothing is written for a user that
 * is gone.
 */
export async function ensureAiSettingsRow(db: AiDbClient, userId: string): Promise<void> {
  await db.$executeRaw`
    INSERT INTO ai_settings (user_id, enabled, updated_at)
    SELECT id, true, now() FROM users WHERE id = ${userId}::uuid
    ON CONFLICT (user_id) DO NOTHING`;
}
