/**
 * Every way a link gets saved (ADR 0063 section 7, auto-tag pipeline): the server decides from it
 * what the save may do on its own (domain rules, AI, folder). Set by the code path, never read from
 * a request header.
 */
export const LINK_SAVE_SOURCE = {
  Web: 'web',
  Extension: 'extension',
  Import: 'import',
  Mcp: 'mcp',
  Shared: 'shared',
} as const;
