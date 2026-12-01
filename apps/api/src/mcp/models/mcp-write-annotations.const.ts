/** The annotations of `save_link`: it writes (adds a link), destroys nothing, repeats are deduplicated, and it loads the page. */
export const MCP_WRITE_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;
