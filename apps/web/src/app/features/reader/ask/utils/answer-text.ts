import type { StreamingSegment } from '@shelfmark/ui';

/**
 * The answer as plain text for Copy, Add to digest and Save as note. `citations` keeps the `[¶N]`
 * markers (a copy or a note is read away from the article, so they say where it came from); without
 * them the text reads as the person's own sentences (a digest point). Runs of white space collapse
 * and a space left before punctuation by a removed marker is closed.
 */
export function answerAsText(
  segments: readonly StreamingSegment[],
  options: { citations: boolean },
): string {
  return segments
    .map((segment) => {
      if ('text' in segment) {
        return segment.text;
      }
      return options.citations ? `[¶${segment.cite}]` : '';
    })
    .join('')
    .replace(/[^\S\n]+/gu, ' ')
    .replace(/ +([.,;:!?])/gu, '$1')
    .trim();
}
