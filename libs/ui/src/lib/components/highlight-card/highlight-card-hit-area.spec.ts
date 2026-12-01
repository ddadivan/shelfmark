import { describe, expect, it } from 'vitest';
import { compileScss, mediaBlocks, withoutMedia } from '../../../testing/scss';

const COARSE = /pointer:\s*coarse/;

function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) {
    return '';
  }
  return css.slice(start, css.indexOf('}', start));
}

describe('HighlightCard hit areas', () => {
  const css = compileScss('lib/components/highlight-card/highlight-card.component.scss');
  const plain = withoutMedia(css, COARSE);
  const coarse = mediaBlocks(css, COARSE).join('\n');

  it('"Add note" grows from 16px to 24px with an invisible ::after that stays inside the 8px gap', () => {
    const inset = /inset: -0\.25rem -0\.25rem/.exec(rule(plain, '.ui-highlight-card__add::after'));
    expect(inset).not.toBeNull();
    // 4px up: half of the 8px (`space-2`) gap above it, the passage button taking none.
    expect(plain).toMatch(/:host \{[^}]*gap: var\(--space-2\)/);
    expect(plain).not.toMatch(/__quote-button::after/);
  });

  it("on touch both are real 44px boxes, so neither can steal the other's tap", () => {
    expect(coarse).toMatch(/__add\s*\{[^}]*min-block-size: 2\.75rem/);
    expect(coarse).toMatch(/__quote-button\s*\{[^}]*min-block-size: 2\.75rem/);
    expect(coarse).not.toMatch(/::after/);
  });

  it('the passage button is at least 24px high on a pointer', () => {
    expect(rule(plain, '.ui-highlight-card__quote-button')).toContain('min-block-size: 1.5rem');
  });
});
