/**
 * The tools of the MCP server (ADR 0054): five read-only ones, plus `save_link` for "Read and save"
 * tokens only. Nothing else is ever exposed (no delete, admin or settings); `tools/list` is pinned by specs.
 */
export const MCP_TOOL_NAME = {
  SearchLinks: 'search_links',
  GetLink: 'get_link',
  ListFolders: 'list_folders',
  ListTags: 'list_tags',
  GetHighlights: 'get_highlights',
  SaveLink: 'save_link',
} as const;
