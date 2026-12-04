import { isStorableUrl, LINK_LIMIT, normalizeUrl, withDefaultScheme } from '@shelfmark/contracts';
import { FILE_NAME_EXTENSIONS } from './models/file-name-extensions.const';
import { KNOWN_LINK_ZONES } from './models/known-link-zones.const';
import type { ParsedPaste } from './models/parsed-paste.interface';
import { PASTE_LIMIT } from './models/paste-limits.const';

/**
 * A link candidate inside any text: an explicit `http(s)://` URL, or a bare domain
 * (`dev.to/ngrx/signalstore-testing`, `www.example.com`, `Libraries.dev`; `isBareLink` decides
 * whether a bare one is a link). A bare domain needs a dotted host that ends in a letter-only
 * top-level label of two or more letters, so "e.g." or "v1.2" are not candidates. Whitespace,
 * quotes and angle brackets end a link. A bare domain never runs into a scheme:
 * in `React Native.https://libraries.dev` (a URL glued to the end of a sentence, as social posts
 * copy) `Native.https` is not taken for a domain, so the URL after it is found.
 * That look-ahead scans at most 64 characters, so a long word before `://` stays linear. A
 * Markdown link ends at `](`: `[https://libraries.dev](https://libraries.dev)` and
 * `[lnkd.in/x](https://lnkd.in/x)` (how notes and chat apps copy a post) give the link, not one
 * long string with the brackets in it.
 */
const LINK_PATTERN =
  /\bhttps?:\/\/(?:(?!,https?:\/\/|\]\()[^\s<>"'`])+|(?<![@\w.\-/:])(?:www\.)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?![\w-]{0,64}:\/\/)(?::\d{2,5})?(?:\/(?:(?!\]\()[^\s<>"'`])*)?/giu;

/** Punctuation that ends a sentence rather than the link. */
const TRAILING = new Set([
  '.',
  ',',
  ';',
  ':',
  '!',
  '?',
  "'",
  '"',
  '»',
  '”',
  '’',
  ')',
  ']',
  '}',
  '*',
  '_',
]);

/**
 * Code around a host, not a link: a call glued to it (`x.dev(`), an assignment (`x.dev =`), a
 * member of `this` / `window` (`this.x.dev`). A spaced bracket or a semicolon stays prose:
 * `Libraries.dev (components)`, `check libraries.dev; then`.
 */
const CODE_AFTER = /^(?:\(|\s*=(?![=>]))/u;
const CODE_BEFORE = /^(?:this|self|window|document|globalThis)\./iu;

/**
 * Whether a bare match (no scheme) is a link at all:
 * - it has a path or a `www.` host;
 * - or it is the whole line (`example.com` alone on a line, #405);
 * - or it ends in a known zone written in lower case (`Libraries.dev` inside a sentence,
 *   `KNOWN_LINK_ZONES`, author decision Dec 4, 2026) and does not read as code (`CODE_AFTER`,
 *   `CODE_BEFORE`).
 *
 * A file-name ending (`notes.txt`, `Node.js`) is never a bare link without a path.
 */
function isBareLink(match: string, wholeLine: boolean, after: string): boolean {
  if (match.includes('/') || /^www\./iu.test(match)) {
    return true;
  }
  const zone = match.replace(/:\d+$/u, '').split('.').pop() ?? '';
  if (FILE_NAME_EXTENSIONS.includes(zone.toLowerCase())) {
    return false;
  }
  return (
    wholeLine ||
    (KNOWN_LINK_ZONES.includes(zone) && !CODE_AFTER.test(after) && !CODE_BEFORE.test(match))
  );
}

/** A bare domain's host in lower case (`Libraries.dev/A` becomes `libraries.dev/A`). */
function lowerHost(bare: string): string {
  const slash = bare.indexOf('/');
  return slash === -1
    ? bare.toLowerCase()
    : `${bare.slice(0, slash).toLowerCase()}${bare.slice(slash)}`;
}

/**
 * Cuts sentence punctuation off the end of a match. A closing parenthesis stays when the link
 * opened one (`https://en.wikipedia.org/wiki/Angular_(web_framework)`).
 */
function trimTrailing(match: string): string {
  let link = match;
  while (link.length > 0 && TRAILING.has(link.charAt(link.length - 1))) {
    if (link.endsWith(')') && count(link, '(') >= count(link, ')')) {
      return link;
    }
    link = link.slice(0, -1);
  }
  return link;
}

function count(text: string, char: string): number {
  return text.split(char).length - 1;
}

/**
 * The link as it will be saved: `https://` and a lower-case host for a bare domain, `null` when it
 * is not a storable http(s) URL. `after` is the text of the line after the match.
 */
function toUrl(match: string, wholeLine: boolean, after: string): string | null {
  const trimmed = trimTrailing(match);
  const scheme = /^https?:\/\//iu.test(trimmed);
  if (!scheme && !isBareLink(trimmed, wholeLine, after)) {
    return null;
  }
  const url = scheme ? trimmed : withDefaultScheme(lowerHost(trimmed));
  return isStorableUrl(url) ? url : null;
}

/** A non-link line for the list: trimmed, inner whitespace collapsed, shortened by code points. */
function skippedText(line: string): string {
  const text = line.replace(/\s+/gu, ' ').trim();
  const chars = [...text];
  return chars.length > PASTE_LIMIT.SkippedLength
    ? `${chars.slice(0, PASTE_LIMIT.SkippedLength - 1).join('')}…`
    : text;
}

/**
 * Reads the links out of pasted text: one link per line, or links anywhere inside a message, a
 * list or a note. Bare domains (`isBareLink`) become `https://` links. The same link twice (by
 * `normalizeUrl`, so `utm_*`, a fragment, a trailing slash or the case of the host do not count)
 * is kept once. Lines without a link are listed as skipped, at most `PASTE_LIMIT.SkippedMax`;
 * `skippedCount` counts them all. At most `LINK_LIMIT.BatchMax` links are kept, the rest is
 * counted in `overflow`. Pure.
 */
export function parsePastedLinks(text: string): ParsedPaste {
  const links: string[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  let found = 0;
  let skippedCount = 0;
  for (const line of text.slice(0, PASTE_LIMIT.TextMax).split(/\r\n|\r|\n/u)) {
    let lineHasLink = false;
    for (const match of line.matchAll(LINK_PATTERN)) {
      const after = line.slice(match.index + match[0].length);
      const url = toUrl(match[0], match[0] === trimTrailing(line.trim()), after);
      if (url === null) {
        continue;
      }
      lineHasLink = true;
      const key = normalizeUrl(url).toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      found++;
      if (links.length < LINK_LIMIT.BatchMax) {
        links.push(url);
      }
    }
    const rest = line.trim();
    if (!lineHasLink && rest !== '') {
      skippedCount++;
      if (skipped.length < PASTE_LIMIT.SkippedMax) {
        skipped.push(skippedText(rest));
      }
    }
  }
  return { links, skipped, skippedCount, overflow: found - links.length, found };
}
