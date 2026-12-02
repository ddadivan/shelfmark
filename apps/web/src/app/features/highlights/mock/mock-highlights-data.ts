import { inject, Service } from '@angular/core';
import {
  displayHost,
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  readerArticleText,
  type Highlight,
  type HighlightLinkRef,
  type HighlightListItem,
  type LinkHighlightSummary,
  type LinkResponse,
  type ReaderText,
} from '@shelfmark/contracts';
import { MS_PER_DAY } from '../../../core/models/ms-per-day.const';
import { MockLibraryData } from '../../links/mock/mock-library-data';
import { blockNumberAt } from '../../reader/highlights/utils/block-number-at';
import { mockReaderArticle } from '../../reader/mock/mock-reader-article';
import { MOCK_HIGHLIGHT_NOTES } from './models/mock-highlight-notes.const';
import { MOCK_HIGHLIGHTS_SEED } from './models/mock-highlights-seed.const';
import { mockHighlightSentences, pickMockSentences } from './mock-highlight-sentences';

/** The passage of the demo orphan: it is in no mock article, so it lands in "Not in the current copy". */
const ORPHAN_TEXT = 'This sentence was in an earlier copy of the page.';
const ORPHAN_NOTE = 'This passage was in an earlier copy of the page.';

let nextId = 0;

/** A new highlight id (a UUID, as the API makes them). */
export function newMockHighlightId(): string {
  nextId += 1;
  return globalThis.crypto?.randomUUID?.() ?? `mock-highlight-${nextId}`;
}

/**
 * MOCK (Shelf): the one in-memory store behind every mock highlight API (the Reader's per-link
 * `MockHighlightsApi` and the across-links `MockHighlightsLibraryApi`), so a highlight made in the
 * Reader shows up on the Highlights page and in a card's line, and a link's `highlights` summary
 * (count and first passage, like `LinkResponse.highlights`) is rewritten into the mock library
 * after every change. The library starts with highlights on its readable links (real sentences of
 * their mock article, so each shows as a mark in the Reader), spread over the last months
 * (several older than the 30 days Revisit needs), some with notes, and one orphaned highlight
 * ("Not in the current copy") on the second readable link. A reload forgets everything.
 */
@Service()
export class MockHighlightsData {
  private readonly library = inject(MockLibraryData);
  private readonly byLink = new Map<string, Highlight[]>();
  private readonly texts = new Map<string, ReaderText | null>();
  private seeded = false;

  constructor() {
    // The summaries are on the library's links from the moment this exists (the mock links API injects it).
    this.ensureSeeded();
  }

  /** Seeds the library once and puts the summaries on its links; safe to call often. */
  ensureSeeded(): void {
    if (this.seeded) {
      return;
    }
    this.seeded = true;
    const now = Date.now();
    const readable = this.library.links.filter((link) => this.canonical(link.id) !== null);
    readable.forEach((link, index) => {
      // The one orphan sits on a different article than the first, which has only anchored ones.
      const items: Highlight[] = index === MOCK_HIGHLIGHTS_SEED.OrphanAt ? [this.orphan(link)] : [];
      const count = MOCK_HIGHLIGHTS_SEED.Counts[index] ?? 0;
      const canonical = this.canonical(link.id);
      if (canonical && count > 0) {
        const sentences = mockHighlightSentences(
          canonical.text,
          MOCK_HIGHLIGHTS_SEED.SentenceMin,
          MOCK_HIGHLIGHTS_SEED.SentenceMax,
        );
        pickMockSentences(sentences, count, index).forEach((sentence, at) => {
          const days =
            MOCK_HIGHLIGHTS_SEED.Days[(index * 5 + at * 3) % MOCK_HIGHLIGHTS_SEED.Days.length] ?? 1;
          const stamp = new Date(now - days * MS_PER_DAY - at * 60_000).toISOString();
          items.push({
            id: newMockHighlightId(),
            linkId: link.id,
            text: canonical.text.slice(sentence.start, sentence.end),
            note:
              (index + at) % 3 === 1
                ? (MOCK_HIGHLIGHT_NOTES[(index + at) % MOCK_HIGHLIGHT_NOTES.length] ?? null)
                : null,
            origin: HIGHLIGHT_ORIGIN.Own,
            fromName: null,
            anchored: true,
            startOffset: sentence.start,
            endOffset: sentence.end,
            blockNumber: blockNumberAt(canonical.segments, sentence.start),
            createdAt: stamp,
            updatedAt: stamp,
          });
        });
      }
      this.byLink.set(link.id, items);
    });
    this.syncSummaries();
  }

  /** Whether the link is in the mock library. */
  hasLink(linkId: string): boolean {
    return this.library.links.some((link) => link.id === linkId);
  }

  /** The canonical text of the link's mock article; `null` for a kind without text. */
  canonical(linkId: string): ReaderText | null {
    if (!this.texts.has(linkId)) {
      const link = this.library.links.find((item) => item.id === linkId);
      const article = link ? mockReaderArticle(link) : null;
      this.texts.set(linkId, article ? readerArticleText(article) : null);
    }
    return this.texts.get(linkId) ?? null;
  }

  /** The stored items of a link. */
  itemsOf(linkId: string): Highlight[] {
    this.ensureSeeded();
    let items = this.byLink.get(linkId);
    if (!items) {
      items = [];
      this.byLink.set(linkId, items);
    }
    return items;
  }

  /** Replaces a link's items and rewrites its summary. */
  setItems(linkId: string, items: Highlight[]): void {
    this.byLink.set(linkId, items);
    this.syncSummaries();
  }

  /** Reading order, orphaned ones last (like `GET /api/links/:id/highlights`). */
  sorted(linkId: string): Highlight[] {
    return this.itemsOf(linkId).toSorted((a, b) =>
      a.anchored === b.anchored ? a.startOffset - b.startOffset : a.anchored ? -1 : 1,
    );
  }

  find(id: string): Highlight | undefined {
    this.ensureSeeded();
    for (const items of this.byLink.values()) {
      const found = items.find((item) => item.id === id);
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  replace(updated: Highlight): void {
    this.setItems(
      updated.linkId,
      this.itemsOf(updated.linkId).map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  /** Every highlight of a live link with the link it belongs to, in no particular order. */
  listItems(): HighlightListItem[] {
    this.ensureSeeded();
    const items: HighlightListItem[] = [];
    for (const link of this.library.links) {
      const ref = this.refOf(link);
      for (const highlight of this.sorted(link.id)) {
        items.push({ ...highlight, link: ref });
      }
    }
    return items;
  }

  /** The `highlights` summary of a link (`null` without highlights). */
  summaryOf(linkId: string): LinkHighlightSummary | null {
    const items = this.sorted(linkId);
    const first = items[0];
    return first
      ? { count: items.length, first: first.text.slice(0, HIGHLIGHT_LIMIT.SummaryFirstMax) }
      : null;
  }

  private refOf(link: LinkResponse): HighlightLinkRef {
    return {
      id: link.id,
      title: link.title,
      host: displayHost(link.url),
      faviconUrl: link.faviconUrl,
    };
  }

  /** Writes the summaries into the mock library, so cards and the Link page read the same state. */
  private syncSummaries(): void {
    this.library.links = this.library.links.map((link) => {
      const summary = this.byLink.has(link.id) ? this.summaryOf(link.id) : link.highlights;
      return JSON.stringify(summary) === JSON.stringify(link.highlights)
        ? link
        : { ...link, highlights: summary };
    });
  }

  private orphan(link: LinkResponse): Highlight {
    const created = link.createdAt || new Date(0).toISOString();
    return {
      id: newMockHighlightId(),
      linkId: link.id,
      text: ORPHAN_TEXT,
      note: ORPHAN_NOTE,
      origin: HIGHLIGHT_ORIGIN.Own,
      fromName: null,
      anchored: false,
      startOffset: 0,
      endOffset: ORPHAN_TEXT.length,
      blockNumber: null,
      createdAt: created,
      updatedAt: created,
    };
  }
}
