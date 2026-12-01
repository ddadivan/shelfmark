/** What a row of the search dialog opens; the prefix of its value (`link:<id>`). */
export const SEARCH_RESULT_KIND = {
  Link: 'link',
  Folder: 'folder',
  Tag: 'tag',
  All: 'all',
  /** A link found by meaning (AI-3), opened like a link. */
  Meaning: 'meaning',
  /** "Ask your shelf" with the query (AI-4): hands the text to Ask. */
  Ask: 'ask',
  /** A highlight whose passage or note has the words: opens its article at that place. */
  Highlight: 'highlight',
  /** "Show all in Highlights": the Highlights page with the query. */
  HighlightsAll: 'highlights-all',
  /** A recent search (the empty field of the full-screen search): searches it again. */
  Recent: 'recent',
} as const;
