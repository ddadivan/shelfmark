/** Arguments of the MCP `save_link` tool (ADR 0054 amendment: write access). */
export interface McpSaveLinkArguments {
  /** An http(s) address (a missing scheme becomes `https://`), at most `LINK_LIMIT.UrlMax` characters. */
  url: string;
  /** The title; the page title is used when left out. */
  title?: string;
  /** A note, at most `LINK_LIMIT.NoteMax` characters. */
  note?: string;
  /** One of the user's folders: its path from `list_folders` ("Reading / Rust"), its name when that is unique, or its id. Never created. */
  folder?: string;
  /** Tag names, at most `LINK_LIMIT.TagsMax`; missing tags are created. */
  tags?: string[];
}
