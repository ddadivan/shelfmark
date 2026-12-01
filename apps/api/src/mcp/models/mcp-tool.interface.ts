import type { McpTokenAccess } from '@shelfmark/contracts';
import type { McpParseResult } from './mcp-parse-result.type';
import type { McpPrincipal } from './mcp-principal.interface';
import type { McpToolDefinition } from './mcp-tool-definition.interface';
import type { McpToolOutcome } from './mcp-tool-outcome.type';

/**
 * One tool: its definition, a narrowing parser for the arguments (unknown keys refused) and `run`,
 * which queries only `principal.userId` and returns allow-listed data. A tool with `requiredAccess`
 * is listed and callable only for tokens with that access (`McpToolRegistry`); without it the tool
 * is read-only and open to every token.
 */
export interface McpTool<TArgs> {
  readonly definition: McpToolDefinition;
  readonly requiredAccess?: McpTokenAccess;
  parse(args: Record<string, unknown>): McpParseResult<TArgs>;
  run(principal: McpPrincipal, args: TArgs): Promise<McpToolOutcome>;
}
