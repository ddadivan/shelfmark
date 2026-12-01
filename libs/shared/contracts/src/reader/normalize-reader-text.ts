const SINGLE_QUOTES = /[‘’‚‛′´`]/;
const DOUBLE_QUOTES = /[“”„‟″«»]/;
const DASHES = /[‐‑‒–—―−]/;
const WHITESPACE = /\s/u;
const COMBINING_MARK = /\p{M}/u;

/** A text folded for matching, with the original range every folded character came from. */
export interface NormalizedReaderText {
  text: string;
  /** `starts[i]`: original offset where folded character `i` begins. */
  starts: number[];
  /** `ends[i]`: original offset after the characters folded into character `i`. */
  ends: number[];
}

function foldChar(char: string): string {
  // Only a lone code point folds; a cluster with combining marks is kept as it is.
  if (char.length !== 1) return char;
  if (SINGLE_QUOTES.test(char)) return "'";
  if (DOUBLE_QUOTES.test(char)) return '"';
  if (DASHES.test(char)) return '-';
  return char;
}

/**
 * Folds a text for the third resolver step (ADR 0063): Unicode NFC (a base character with its
 * combining marks is composed as one cluster), every whitespace run (also no-break spaces and
 * line breaks) becomes one space, typographic quotes and dashes become ASCII ones. Case is kept.
 * Every folded character remembers the original range it came from, so a match maps back to
 * offsets in the unfolded text.
 */
export function normalizeReaderText(source: string): NormalizedReaderText {
  const out: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;
  while (index < source.length) {
    const first = String.fromCodePoint(source.codePointAt(index) ?? 0);
    let end = index + first.length;
    if (WHITESPACE.test(first)) {
      while (end < source.length && WHITESPACE.test(source.charAt(end))) end += 1;
      out.push(' ');
      starts.push(index);
      ends.push(end);
      index = end;
      continue;
    }
    let cluster = first;
    while (end < source.length) {
      const next = String.fromCodePoint(source.codePointAt(end) ?? 0);
      if (!COMBINING_MARK.test(next)) break;
      cluster += next;
      end += next.length;
    }
    for (const char of foldChar(cluster.normalize('NFC'))) {
      out.push(char);
      starts.push(index);
      ends.push(end);
      // A character outside the BMP is two UTF-16 units: keep the maps indexed by unit.
      if (char.length > 1) {
        starts.push(index);
        ends.push(end);
      }
    }
    index = end;
  }
  return { text: out.join(''), starts, ends };
}
