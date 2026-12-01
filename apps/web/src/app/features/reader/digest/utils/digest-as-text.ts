/** What "Copy as text" writes: a heading, the points and the quoted passages. */
export interface DigestText {
  /** "Key points" or "Key points: <goal>", already translated. */
  heading: string;
  points: readonly string[];
  /** The ticked quotes' passages. */
  quotes: readonly string[];
  /** Heading of the quotes ("Quotes from your highlights"), already translated. */
  quotesHeading: string;
}

/** The Digest as plain text: `- point` lines, then the quotes in curly quotes. Nothing when it is empty. */
export function digestAsText(digest: DigestText): string {
  const points = digest.points.map((point) => point.trim()).filter((point) => point !== '');
  if (points.length === 0 && digest.quotes.length === 0) {
    return '';
  }
  const lines = [digest.heading, '', ...points.map((point) => `- ${point}`)];
  if (digest.quotes.length > 0) {
    lines.push('', digest.quotesHeading, ...digest.quotes.map((quote) => `“${quote}”`));
  }
  return lines.join('\n');
}
