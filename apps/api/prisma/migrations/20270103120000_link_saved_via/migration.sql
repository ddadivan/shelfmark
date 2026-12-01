-- Link page "Saved via <token name>" (ADR 0063 section 7): the MCP token's name at save time.
-- Expand only: one nullable column, so a running deploy is unaffected. A snapshot, not a foreign
-- key: it stays when the token is renamed or revoked. NULL for every other way of saving.
ALTER TABLE "links" ADD COLUMN "saved_via" VARCHAR(40);
