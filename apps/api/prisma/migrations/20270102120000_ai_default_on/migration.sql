-- AI on by default (ADR 0063 section 7): a new account has AI on, and so does an existing one that
-- never made a choice. Expand only: a default and a data update, so a running deploy is unaffected.
ALTER TABLE "ai_settings" ALTER COLUMN "enabled" SET DEFAULT true;

-- Never decided = AI off, never turned on (`enabled_at` unset: turning AI on sets it, and turning it
-- off later keeps it) and the one-time AI announcement never shown (`announcement_seen_at` unset: the
-- web app marks it seen as it opens, so any account that was asked and did not turn AI on stays off).
-- Anyone who turned AI off keeps it off.
UPDATE "ai_settings"
SET "enabled" = true
WHERE "enabled" = false
  AND "enabled_at" IS NULL
  AND "announcement_seen_at" IS NULL;
