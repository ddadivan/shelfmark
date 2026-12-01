-- AI on by default (ADR 0063 section 7): every account whose AI was never turned off has AI on.
-- Data only, so a running deploy is unaffected. The column default stays false on purpose: during a
-- deploy the old code still creates `ai_settings` rows, and with a default of true those rows
-- would turn AI on for an account that never saw the new notices. The new code inserts
-- `enabled = true` explicitly for a never-decided account (`ensureAiSettingsRow`, the settings
-- upsert), and a later migration may flip the default once only the new code runs.
--
-- Never turned off = AI off and never turned on (`enabled_at` unset: turning AI on sets it, and
-- turning it off later keeps it, so anyone who turned AI on and then off stays off). That includes
-- accounts that saw the old AI announcement and closed it (the web app marked it seen as it opened)
-- or answered "Not now": they are switched on too. Their "announcement seen" is cleared, so the web
-- app shows them the new informational notice once (AI is on, what is sent, Turn off AI). Old code
-- never creates a row with enabled = true, and an old web app shows the announcement only while AI
-- is off, so neither shows the old "Turn on AI" dialog to a switched-on row.
UPDATE "ai_settings"
SET "enabled" = true, "announcement_seen_at" = NULL
WHERE "enabled" = false
  AND "enabled_at" IS NULL;
