/** One highlight of a demo copy: a quote that must occur in one paragraph, and an optional note. */
export interface DemoReaderHighlight {
  quote: string;
  note?: string;
}

/** A stored Reader copy of a seed link with highlights on it (the copy is repository-owned text, never fetched). */
export interface DemoReaderCopy {
  /** `url` of the seed link the copy belongs to. */
  url: string;
  title: string;
  paragraphs: string[];
  highlights: DemoReaderHighlight[];
}
