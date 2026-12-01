/**
 * What a personal MCP token may do (Shelf 15-tools "Access"): `read` searches and reads the
 * links; `save` may also save new links through the `save_link` tool (listed and callable only for
 * `save` tokens, ADR 0054 amendment). Fixed at creation.
 */
export const MCP_TOKEN_ACCESS = {
  Read: 'read',
  Save: 'save',
} as const;
