const MAX_LENGTH = 50;

/** Control, format (zero width, bidi overrides), surrogate, private-use and unassigned characters. */
const INVISIBLE = /\p{C}/gu;
/** A scheme separator, a `www.` prefix or a dotted host-like word (`example.com`): a link, not a name. */
const URL_LOOKING = /:\/\/|(?:^|[^\p{L}\p{N}])www\.|[\p{L}\p{N}-]\.\p{L}{2,}/iu;

/**
 * The first word of a display name, at most 50 characters: the only part of the owner a public
 * page shows ("Shared by Dmytro"). Invisible characters (control, zero width, bidi overrides) are
 * stripped from it. An empty name, or a word that looks like an email address or a link, gives an
 * empty string; the page then words it without one.
 */
export function firstName(name: string): string {
  const [word = ''] = name.trim().split(/\s+/u);
  const first = word.replace(INVISIBLE, '');
  // A display name that is an email address (some providers use it) is never published.
  if (first.includes('@') || URL_LOOKING.test(first)) {
    return '';
  }
  return [...first].slice(0, MAX_LENGTH).join('');
}
