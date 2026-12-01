/**
 * `text` made to fit at most `max` characters (a digest point, a quote in the Digest): whole when it fits, else cut at
 * the last sentence end that fits when that keeps more than half of it, else at the last word
 * with an ellipsis.
 */
export function fitText(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  const head = text.slice(0, max);
  const sentence = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
  if (sentence > max / 2) {
    return head.slice(0, sentence + 1);
  }
  const word = head.slice(0, max - 1).lastIndexOf(' ');
  return `${head.slice(0, word > 0 ? word : max - 1).trimEnd()}…`;
}
