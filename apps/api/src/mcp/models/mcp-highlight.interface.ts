/**
 * A highlight as the MCP tools return it (ADR 0063 section 5): the audited allow-list, `toMcpHighlight`
 * is the only producer. Never the highlight's id, offsets, prefix, suffix, hash, origin or sender
 * name, and never an id of the user.
 */
export interface McpHighlight {
  /** The link's id, for `get_link`. */
  linkId: string;
  linkTitle: string;
  linkUrl: string;
  /** The highlighted passage. */
  text: string;
  /** ISO time the passage was highlighted. */
  createdAt: string;
  /** Only for tokens created with "Include my notes"; `null` when the highlight has no note. */
  note?: string | null;
}
