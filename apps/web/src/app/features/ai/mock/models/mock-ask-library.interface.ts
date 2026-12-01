import type { LinkResponse } from '@shelfmark/contracts';

/** The mock library as the Ask planner reads it. */
export interface MockAskLibrary {
  /** Live links, newest first. */
  readonly links: readonly LinkResponse[];
  /** Links closest to a question by meaning (title, tags, summary), best first. */
  rank(question: string): LinkResponse[];
  /** How many highlights the person has, for the "Looked through your N highlights" step. */
  highlightCount(): number;
  /** A link as the API returns it (folder, tags resolved). */
  view(link: LinkResponse): LinkResponse;
}
