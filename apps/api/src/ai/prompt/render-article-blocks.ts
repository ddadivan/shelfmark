import { readerArticleText, type ReaderArticle } from '@shelfmark/contracts';

/** The numbered blocks of a stored copy as the model reads them. */
export interface RenderedArticle {
  /** One `¶N text` line per block that has text, joined with a newline. */
  text: string;
  /** Blocks of the copy, with or without text: the bound of every `¶N` citation. */
  blockCount: number;
  /** Blocks whose text is in `text` (the last one may be cut). */
  sent: number;
  /** Text was left out at `maxChars`. */
  cut: boolean;
}

/** Untrusted page text as one plain line: whitespace and control characters collapse, no `¶`, `<` escaped. */
function line(text: string): string {
  return text
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .replaceAll('¶', ' ')
    .replaceAll('<', '&lt;')
    .trim();
}

/**
 * The stored copy as numbered blocks (ADR 0063 section 5): `¶N` is `blockIndex + 1` as everywhere
 * else (highlights, citations), text leaves of a block (list items, table cells) joined with `; `,
 * blocks without text left out but still counted, the whole capped at `maxChars` (the block that
 * crosses the cap is cut, the rest dropped). One line per block, so page text cannot fake a `¶N`
 * line start; `¶` and `<` in the page text never survive.
 */
export function renderArticleBlocks(article: ReaderArticle, maxChars: number): RenderedArticle {
  const canonical = readerArticleText(article, { hash: false });
  const perBlock = new Map<number, string[]>();
  for (const segment of canonical.segments) {
    const parts = perBlock.get(segment.blockIndex) ?? [];
    parts.push(canonical.text.slice(segment.start, segment.end));
    perBlock.set(segment.blockIndex, parts);
  }
  const lines: string[] = [];
  let used = 0;
  let sent = 0;
  let cut = false;
  for (const [blockIndex, parts] of [...perBlock.entries()].sort((a, b) => a[0] - b[0])) {
    const body = line(parts.join('; '));
    if (body === '') continue;
    const prefix = `¶${blockIndex + 1} `;
    const separator = lines.length === 0 ? 0 : 1;
    const room = maxChars - used - separator - prefix.length;
    if (room <= 0) {
      cut = true;
      break;
    }
    const kept = body.length > room ? body.slice(0, room) : body;
    lines.push(prefix + kept);
    used += separator + prefix.length + kept.length;
    sent += 1;
    if (kept.length < body.length) {
      cut = true;
      break;
    }
  }
  return { text: lines.join('\n'), blockCount: article.blocks.length, sent, cut };
}
