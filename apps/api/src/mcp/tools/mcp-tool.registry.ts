import { Injectable } from '@nestjs/common';
import { MCP_ERROR_MESSAGE } from '@shelfmark/contracts';
import { MCP_TOOL_CALL_KIND } from '../models/mcp-tool-call-kind.const';
import type { McpPrincipal } from '../models/mcp-principal.interface';
import type { McpTool } from '../models/mcp-tool.interface';
import type { McpToolCall } from '../models/mcp-tool-call.type';
import type { McpToolDefinition } from '../models/mcp-tool-definition.interface';
import type { McpToolEntry } from '../models/mcp-tool-entry.interface';
import { GetHighlightsTool } from './get-highlights.tool';
import { GetLinkTool } from './get-link.tool';
import { ListFoldersTool } from './list-folders.tool';
import { ListTagsTool } from './list-tags.tool';
import { SaveLinkTool } from './save-link.tool';
import { SearchLinksTool } from './search-links.tool';

function toEntry<T>(tool: McpTool<T>): McpToolEntry {
  return {
    definition: tool.definition,
    requiredAccess: tool.requiredAccess,
    async call(principal, args) {
      const parsed = tool.parse(args);
      if (parsed.kind === MCP_TOOL_CALL_KIND.Invalid) return parsed;
      return tool.run(principal, parsed.value);
    },
  };
}

function allowed(entry: McpToolEntry, principal: McpPrincipal): boolean {
  return entry.requiredAccess === undefined || entry.requiredAccess === principal.access;
}

/**
 * The tools of the MCP server, in `tools/list` order: the five read-only tools for every token, then
 * `save_link` for "Read and save" tokens only. `definitions` leaves a tool out for a token that may
 * not call it, and `call` refuses it with a permission error before any argument is looked at.
 */
@Injectable()
export class McpToolRegistry {
  private readonly entries: readonly McpToolEntry[];

  constructor(
    search: SearchLinksTool,
    get: GetLinkTool,
    folders: ListFoldersTool,
    tags: ListTagsTool,
    highlights: GetHighlightsTool,
    save: SaveLinkTool,
  ) {
    this.entries = [
      toEntry(search),
      toEntry(get),
      toEntry(folders),
      toEntry(tags),
      toEntry(highlights),
      toEntry(save),
    ];
  }

  definitions(principal: McpPrincipal): McpToolDefinition[] {
    return this.entries
      .filter((entry) => allowed(entry, principal))
      .map((entry) => entry.definition);
  }

  /** Parses the arguments and runs the tool; an unknown name is `Unknown`, a forbidden tool an `Error`. */
  call(name: string, principal: McpPrincipal, args: Record<string, unknown>): Promise<McpToolCall> {
    const entry = this.entries.find((candidate) => candidate.definition.name === name);
    if (!entry) return Promise.resolve({ kind: MCP_TOOL_CALL_KIND.Unknown });
    if (!allowed(entry, principal)) {
      return Promise.resolve({
        kind: MCP_TOOL_CALL_KIND.Error,
        message: MCP_ERROR_MESSAGE.SaveNotAllowed,
      });
    }
    return entry.call(principal, args);
  }
}
