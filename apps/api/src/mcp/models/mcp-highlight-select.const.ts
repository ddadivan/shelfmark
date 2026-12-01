/**
 * The only highlight columns the MCP tools read (ADR 0063 section 5). The note is read for the
 * mapper, which drops it unless the token includes notes.
 */
export const MCP_HIGHLIGHT_SELECT = {
  text: true,
  note: true,
  createdAt: true,
  link: { select: { id: true, url: true, title: true } },
} as const;
