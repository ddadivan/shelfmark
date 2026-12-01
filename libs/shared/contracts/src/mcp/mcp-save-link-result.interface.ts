/** What `save_link` answers (`structuredContent`): the saved link and whether this call created it. */
export interface McpSaveLinkResult {
  /** `false` when the same address was saved moments ago and that link is returned (no second link). */
  created: boolean;
  link: Record<string, unknown>;
}
