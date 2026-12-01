-- MCP save_link tool (ADR 0054 amendment): saves per token and UTC day, next to the call count.
-- Expand only: one column with a default, so a running deploy is unaffected.
ALTER TABLE "mcp_token_usage" ADD COLUMN "saves" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "mcp_token_usage" ADD CONSTRAINT "mcp_token_usage_saves_check" CHECK ("saves" >= 0);
