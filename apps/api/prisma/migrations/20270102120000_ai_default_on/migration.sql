-- AI on by default (ADR 0063 section 7): an account that never made a choice has AI on.
-- Data only, so a running deploy is unaffected. The column default stays false on purpose: during a
-- deploy the old code still creates `ai_settings` rows, and with a default of true those rows
-- would turn AI on for an account that never saw the new notices. The new code inserts
-- `enabled = true` explicitly for a never-decided account (`ensureAiSettingsRow`, the settings
-- upsert), and a later migration may flip the default once only the new code runs.
--
-- Never decided = AI off, never turned on (`enabled_at` unset: turning AI on sets it, and turning it
-- off later keeps it) and the one-time AI announcement never shown (`announcement_seen_at` unset: the
-- web app marks it seen as it opens, so any account that was asked and did not turn AI on stays off).
-- Anyone who turned AI off keeps it off. Old code never creates a row with enabled = true.
UPDATE "ai_settings"
SET "enabled" = true
WHERE "enabled" = false
  AND "enabled_at" IS NULL
  AND "announcement_seen_at" IS NULL;
