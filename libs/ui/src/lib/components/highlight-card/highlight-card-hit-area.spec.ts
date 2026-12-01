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

  it('"Add note" grows from 16px to 24px with an invisible ::after, 44px on touch', () => {
    expect(rule(plain, '.ui-highlight-card__add::after')).toContain('inset: -0.25rem');
    expect(coarse).toMatch(/__add::after\s*\{[^}]*inset: -0\.875rem -0\.5rem/);
  });

  it('"Add note" keeps its resting look on touch: no minimum size on the button itself', () => {
    expect(coarse).not.toMatch(/__add\s*\{[^}]*min-(width|height)/);
  });

  it('the passage button is at least 24px high and reaches 44px on touch', () => {
    expect(rule(plain, '.ui-highlight-card__quote-button')).toContain('min-block-size: 1.5rem');
    expect(coarse).toMatch(/__quote-button::after\s*\{[^}]*inset: -0\.625rem 0/);
  });
});
