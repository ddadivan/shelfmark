import type { McpTokenAccess } from '@shelfmark/contracts';

/** Who an MCP call acts for, set on the request by `McpTokenGuard`. Tools query only this user. */
export interface McpPrincipal {
  userId: string;
  /** The personal token the call came with (usage counts per token). */
  tokenId: string;
  /** The token's name now; `save_link` stores it on the link as `saved_via` (a snapshot). */
  tokenName: string;
  /** The token was created with "Include my notes". */
  includeNotes: boolean;
  /** What the token may do: only `save` tokens are offered and may call the write tool. */
  access: McpTokenAccess;
}
