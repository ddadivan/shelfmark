/** Attribute on a text leaf (`ui-reader-spans`): its offset in the article text. */
export const READER_SEG_ATTRIBUTE = 'data-seg';
/** Attribute on text that is drawn but is not article text (the "opens in a new tab" hint). */
export const READER_SEG_SKIP_ATTRIBUTE = 'data-seg-skip';

/** How many characters of the leaf lie before the boundary point (text of skipped nodes excluded). */
function charsBefore(leaf: HTMLElement, container: Node, offset: number): number {
  const doc = leaf.ownerDocument;
  const boundary = doc.createRange();
  boundary.setStart(container, offset);
  boundary.collapse(true);
  const walker = doc.createTreeWalker(leaf, NodeFilter.SHOW_TEXT);
  let total = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest(`[${READER_SEG_SKIP_ATTRIBUTE}]`)) {
      continue;
    }
    const length = node.textContent?.length ?? 0;
    if (boundary.comparePoint(node, length) <= 0) {
      total += length;
    } else if (boundary.comparePoint(node, 0) < 0) {
      total += node === container ? offset : 0;
      break;
    } else {
      break;
    }
  }
  return total;
}

function leafStart(leaf: HTMLElement): number {
  return Number(leaf.getAttribute(READER_SEG_ATTRIBUTE));
}

/**
 * Offsets of a DOM range in the article text, from the `data-seg` leaves under `root`. A boundary
 * between blocks (the article element, a margin) snaps to the nearest text: the start to the next
 * leaf's text, the end to the previous one's. Whitespace at both ends is trimmed with `text`
 * (the article text) so a double click that picks up the trailing space reports the word only.
 * `null` when the range holds no article text.
 */
export function rangeToOffsets(
  range: Range,
  root: HTMLElement,
  text: string,
): { start: number; end: number } | null {
  const seg = `[${READER_SEG_ATTRIBUTE}]`;
  const leafOf = (node: Node): HTMLElement | null =>
    (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(seg) ?? null;
  // Fast path: a boundary inside a leaf is read from that leaf alone (its `data-seg` start plus
  // the text before the point), without walking the other leaves. Only a boundary between
  // leaves (an element container) falls back to scanning the leaves the range touches.
  let touched: HTMLElement[] | null = null;
  const touching = (): HTMLElement[] => {
    touched ??= [...root.querySelectorAll<HTMLElement>(seg)].filter((leaf) =>
      range.intersectsNode(leaf),
    );
    return touched;
  };
  let start: number | null = null;
  const startLeaf = leafOf(range.startContainer);
  if (startLeaf && root.contains(startLeaf)) {
    const before = charsBefore(startLeaf, range.startContainer, range.startOffset);
    if (before < leafLength(startLeaf)) {
      start = leafStart(startLeaf) + before;
    }
  }
  if (start === null) {
    for (const leaf of touching()) {
      const before = charsBefore(leaf, range.startContainer, range.startOffset);
      if (before < leafLength(leaf)) {
        start = leafStart(leaf) + before;
        break;
      }
    }
  }
  let end: number | null = null;
  const endLeaf = leafOf(range.endContainer);
  if (endLeaf && root.contains(endLeaf)) {
    const before = charsBefore(endLeaf, range.endContainer, range.endOffset);
    if (before > 0) {
      end = leafStart(endLeaf) + before;
    }
  }
  if (end === null) {
    for (const leaf of touching().toReversed()) {
      const before = charsBefore(leaf, range.endContainer, range.endOffset);
      if (before > 0) {
        end = leafStart(leaf) + before;
        break;
      }
    }
  }
  if (start === null || end === null) {
    return null;
  }
  while (start < end && /\s/u.test(text.charAt(start))) {
    start += 1;
  }
  while (end > start && /\s/u.test(text.charAt(end - 1))) {
    end -= 1;
  }
  return end > start ? { start, end } : null;
}

/** Length of the article text a leaf draws (skipped nodes excluded). */
function leafLength(leaf: HTMLElement): number {
  const walker = leaf.ownerDocument.createTreeWalker(leaf, NodeFilter.SHOW_TEXT);
  let total = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest(`[${READER_SEG_SKIP_ATTRIBUTE}]`)) {
      total += node.textContent?.length ?? 0;
    }
  }
  return total;
}

/**
 * The leaf element holding an offset of the article text, for scrolling to it: the leaf whose
 * range contains the offset (its end counts), else the last one that starts before it.
 */
export function leafAtOffset(root: HTMLElement, offset: number): HTMLElement | null {
  const leaves = [...root.querySelectorAll<HTMLElement>(`[${READER_SEG_ATTRIBUTE}]`)];
  let found: HTMLElement | null = null;
  for (const leaf of leaves) {
    if (leafStart(leaf) <= offset) {
      found = leaf;
    } else {
      break;
    }
  }
  return found;
}

/**
 * A collapsed-to-one-character range at an offset of the article text, from the `data-seg` leaves
 * under `root` (text of skipped nodes excluded); `null` when the offset is outside the text.
 */
export function rangeAtOffset(root: HTMLElement, offset: number): Range | null {
  const leaf = leafAtOffset(root, offset);
  if (!leaf || offset < 0) {
    return null;
  }
  let rest = offset - leafStart(leaf);
  const walker = leaf.ownerDocument.createTreeWalker(leaf, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest(`[${READER_SEG_SKIP_ATTRIBUTE}]`)) {
      continue;
    }
    const length = node.textContent?.length ?? 0;
    if (rest < length) {
      const range = leaf.ownerDocument.createRange();
      range.setStart(node, rest);
      range.setEnd(node, rest + 1);
      return range;
    }
    rest -= length;
  }
  return null;
}
