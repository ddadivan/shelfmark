import { MCP_TOKEN_ACCESS, type McpTokenAccess } from '@shelfmark/contracts';

/** The CHECK keeps the column to `MCP_TOKEN_ACCESS`; anything else reads as the narrower `read`. */
export function toMcpTokenAccess(value: string): McpTokenAccess {
  return value === MCP_TOKEN_ACCESS.Save ? MCP_TOKEN_ACCESS.Save : MCP_TOKEN_ACCESS.Read;
}
