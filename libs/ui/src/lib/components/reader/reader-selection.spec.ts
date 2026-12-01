import { describe, expect, it } from 'vitest';
import { rangeAtOffset } from './reader-selection';

// Article text: "abc\ndef" (leaf one at 0, leaf two at 4); the second leaf starts with a hint
// that is drawn but is not article text.
function article(): HTMLElement {
  const root = document.createElement('div');
  const leaf = (start: number, ...nodes: (string | HTMLElement)[]): HTMLElement => {
    const p = document.createElement('p');
    p.setAttribute('data-seg', String(start));
    p.append(...nodes);
    return p;
  };
  const hint = document.createElement('span');
  hint.setAttribute('data-seg-skip', '');
  hint.textContent = '(new tab)';
  root.append(leaf(0, 'abc'), leaf(4, hint, 'def'));
  return root;
}

describe('rangeAtOffset', () => {
  it('selects the character at the offset', () => {
    const range = rangeAtOffset(article(), 1);
    expect(range?.toString()).toBe('b');
  });

  it('skips the text of a skipped node', () => {
    const range = rangeAtOffset(article(), 4);
    expect(range?.toString()).toBe('d');
    expect(range?.startContainer.parentElement?.hasAttribute('data-seg-skip')).toBe(false);
  });

  it('answers the first character of the next leaf at a leaf boundary', () => {
    const root = article();
    expect(rangeAtOffset(root, 2)?.toString()).toBe('c');
    expect(rangeAtOffset(root, 4)?.toString()).toBe('d');
  });

  it('answers null for the newline between leaves (no character of its own)', () => {
    expect(rangeAtOffset(article(), 3)).toBeNull();
  });

  it('answers null for a negative offset', () => {
    expect(rangeAtOffset(article(), -1)).toBeNull();
  });

  it('answers null past the end of the text', () => {
    expect(rangeAtOffset(article(), 7)).toBeNull();
    expect(rangeAtOffset(article(), 99)).toBeNull();
  });
});
