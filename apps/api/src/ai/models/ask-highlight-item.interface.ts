/**
 * A highlight as the Ask model sees it (ADR 0063 section 5): the ref of its link instead of ids,
 * the passage with a cap, the note only with "Include my notes". The only shape that leaves the
 * `search_highlights` tool.
 */
export interface AskHighlightItem {
  /** The link's ref in this question (cite it as `[ref]`, show it with `show_links`). */
  ref: number;
  title: string;
  text: string;
  /** Present only when "Include my notes" is on and the highlight has a note. */
  note?: string;
  /** UTC day (`YYYY-MM-DD`) the passage was highlighted. */
  markedOn: string;
}
