import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { compile, compileString } from 'sass';
import { compileScss } from '../testing/scss';
import { COMPACT_MEDIA_QUERY, PHONE_MEDIA_QUERY } from '../lib/utils/media';
import { encapsulateStyle } from '@angular/compiler';
import { MOTION_ATTRIBUTE, MOTION_REDUCED } from '../lib/services/motion';
import {
  CUSTOM_THEME_ATTRIBUTE,
  LAYOUT_ATTRIBUTE,
  THEME,
  THEME_ATTRIBUTE,
  THEME_CUSTOM,
} from '../lib/models/theme';

const STYLES_PATH = 'libs/ui/src/styles';

/**
 * Finds the styles folder. `import.meta.dirname` is the source folder when the spec is not
 * bundled; otherwise Nx runs the target from the workspace root, so walk up from the cwd.
 */
function findStylesDir(): string {
  const direct = import.meta.dirname;
  if (direct && existsSync(resolve(direct, '_ui.scss'))) {
    return direct;
  }
  for (let dir = process.cwd(); ; dir = dirname(dir)) {
    const candidate = resolve(dir, STYLES_PATH);
    if (existsSync(resolve(candidate, '_ui.scss'))) {
      return candidate;
    }
    if (dirname(dir) === dir) {
      throw new Error(`Cannot find ${STYLES_PATH} from ${process.cwd()}`);
    }
  }
}

const STYLES_DIR = findStylesDir();

/** Compiles a Sass snippet against the public API (`@use 'ui' as *;`). */
function css(snippet: string): string {
  return compileString(`@use 'ui' as *;\n${snippet}`, { loadPaths: [STYLES_DIR] }).css;
}

/** Returns the body of every `@media (prefers-reduced-motion: reduce)` block, brace-matched. */
function reducedMotionBlock(output: string): string {
  const opener = /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{/g;
  const bodies: string[] = [];
  for (let m = opener.exec(output); m; m = opener.exec(output)) {
    let depth = 1;
    let i = opener.lastIndex;
    for (; i < output.length && depth > 0; i++) {
      depth += output[i] === '{' ? 1 : output[i] === '}' ? -1 : 0;
    }
    bodies.push(output.slice(opener.lastIndex, i - 1));
  }
  return bodies.join('\n');
}

describe('breakpoint mixins', () => {
  it('cover phone, tablet and desktop with no gap and no overlap, in em only', () => {
    const out = css(
      '.a { @include phone { x: 1; } @include tablet { x: 2; } @include desktop { x: 3; } }',
    );
    expect(out).toContain('@media (width < 40em)');
    expect(out).toContain('@media (40em <= width < 64em)');
    expect(out).toContain('@media (width >= 64em)');
    expect(out).not.toMatch(/\d+px/);
  });

  it('PHONE_MEDIA_QUERY equals the query the phone mixin compiles to', () => {
    expect(css('.a { @include phone { x: 1; } }')).toContain(`@media ${PHONE_MEDIA_QUERY}`);
  });

  it('tablet-up starts exactly where phone ends', () => {
    expect(css('.a { @include tablet-up { x: 1; } }')).toContain('@media (width >= 40em)');
  });

  it('compact (the mobile shell, #316) ends exactly where desktop starts', () => {
    expect(css('.a { @include compact { x: 1; } }')).toContain(`@media ${COMPACT_MEDIA_QUERY}`);
    expect(COMPACT_MEDIA_QUERY).toBe('(width < 64em)');
  });
});

describe('dialog focus', () => {
  it('draws no ring on the dialog panel itself, which takes focus on open', () => {
    const out = css('@include dialog-layout;');
    expect(out).toMatch(/\.cdk-dialog-container:focus \{\s*outline: none;/);
  });
});

describe('focus ring after a pointer', () => {
  it('global.scss hides every ring, host rings included, while the last input was a pointer', () => {
    const output = compile(resolve(STYLES_DIR, 'global.scss'), {
      loadPaths: [resolve(STYLES_DIR, '../../../../node_modules')],
    }).css;
    expect(output).toMatch(
      /:root\[data-ui-input=pointer\] :is\(:focus-visible, :has\(:focus-visible\)\):not\(#ui-input-pointer\) \{\s*outline: none;/,
    );
  });
});

describe('focus mixins', () => {
  it('field-focus removes the global ring only from controls inside the wrapper', () => {
    const out = css('.a { @include field-focus; }');
    expect(out).toMatch(
      /\.a :where\(input, textarea, \[contenteditable\]\):focus-visible \{\s*outline: none;/,
    );
    expect(css('.a { @include focus-ring; }')).not.toContain('outline: none');
  });

  it('focus-ring draws a 2px focus-ring outline at 80% with a 2px offset', () => {
    const out = css('.a { @include focus-ring; }');
    expect(out).toContain(
      'outline: 2px solid color-mix(in srgb, var(--focus-ring) 80%, transparent)',
    );
    expect(out).toContain('outline-offset: 2px');
  });

  it('field-focus turns the border focus-ring with a 3px halo over the fast duration', () => {
    const out = css('.a { @include field-focus; }');
    expect(out).toContain('.a:focus-within');
    expect(out).toContain('border-color: var(--ui-field-focus-border, var(--focus-ring))');
    expect(out).toContain('0 0 0 3px color-mix(in srgb, var(--focus-ring) 22%, transparent)');
    expect(out).toContain('var(--duration-fast)');
  });
});

describe('panel and search field mixins', () => {
  it('panel is the quiet panel: card fill and radius, no edge, no shadow, its own hover step', () => {
    const out = css('.a { @include panel; }');
    expect(out).toContain('background: var(--panel)');
    expect(out).toContain('border-radius: var(--radius-card)');
    expect(out).toContain('border: 0');
    expect(out).toContain('box-shadow: none');
    expect(out).toContain('--surface-hover: var(--panel-hover)');
    expect(out).not.toContain('padding');
  });

  it('panel with rows is a column 6px in from the edge with 2px between rows', () => {
    const out = css('.a { @include panel($rows: true); }');
    expect(out).toContain('flex-direction: column');
    expect(out).toContain('gap: 0.125rem');
    expect(out).toContain('padding: var(--space-1-5)');
  });

  it('search-field-vars carries the header search values from tokens', () => {
    const out = css('.a { @include search-field-vars; }');
    expect(out).toContain('--ui-search-height: 3rem');
    expect(out).toContain('--ui-search-bg: var(--surface-hover)');
    expect(out).toContain('--ui-search-bg-hover: var(--surface-pressed)');
    expect(out).toContain('--ui-search-radius: var(--radius-card)');
    expect(out).toContain('--ui-search-hairline: var(--search-hairline)');
  });
});

describe('utility mixins', () => {
  it('visually-hidden keeps the element out of sight but present', () => {
    const out = css('.a { @include visually-hidden; }');
    expect(out).toContain('position: absolute');
    expect(out).toContain('clip-path: inset(50%)');
  });

  it('line-clamp clamps to the requested number of lines', () => {
    expect(css('.a { @include line-clamp(2); }')).toContain('-webkit-line-clamp: 2');
    expect(css('.a { @include line-clamp(1); }')).toContain('line-clamp: 1');
  });

  it('coarse wraps its content in a pointer: coarse query', () => {
    const out = css('.a { @include coarse { x: 1; } }');
    expect(out).toContain('@media (pointer: coarse)');
  });

  it('hit-area adds an invisible rem-based ::after, with an optional coarse inset', () => {
    const plain = css('.a { @include hit-area(-6px -4px); }');
    expect(plain).toContain('position: relative');
    expect(plain).toContain('inset: -0.375rem -0.25rem');
    expect(plain).toContain('content: ""');
    expect(plain).not.toContain('@media');
    expect(plain).not.toMatch(/\d+px/);

    const coarse = css('.a { @include hit-area(-6px, -10px); }');
    expect(coarse).toContain('inset: -0.375rem');
    expect(coarse).toMatch(/@media \(pointer: coarse\)[\s\S]*inset: -0\.625rem/);
  });

  it('touch-target sets a 44px minimum on coarse pointers only', () => {
    const out = css('.a { @include touch-target; }');
    expect(out).toMatch(/@media \(pointer: coarse\)[\s\S]*min-width: 2\.75rem/);
    expect(out).toContain('min-height: 2.75rem');
    expect(css('.a { @include touch-target(48px); }')).toContain('min-width: 3rem');
  });

  it('rem-list converts every value and keeps 0', () => {
    expect(css('.a { x: rem-list(-6px 0 -16px); }')).toContain('x: -0.375rem 0 -1rem');
  });
});

describe('motion mixins', () => {
  it.each([
    ['enter(pop)', 'ui-pop-in var(--duration-base) var(--ease-out) both'],
    ['enter(disclose)', 'ui-disclose-in var(--duration-base) var(--ease-in-out) both'],
    ['enter(icon)', 'ui-icon-in var(--duration-base) var(--ease-out) both'],
    ['leave(icon)', 'ui-icon-out var(--duration-base) var(--ease-out) both'],
    ['enter(digit)', 'ui-digit-in var(--duration-base) var(--ease-out) both'],
    ['leave(digit)', 'ui-digit-out var(--duration-base) var(--ease-out) both'],
    ['enter(rise)', 'ui-rise-in var(--duration-base) var(--ease-out) both'],
    ['enter(badge)', 'ui-badge-in var(--duration-base) var(--ease-spring) both'],
    ['enter(fade)', 'ui-reveal var(--duration-base) var(--ease-out) both'],
    ['enter(toast)', 'ui-toast-in var(--duration-slow) var(--ease-spring) both'],
    ['enter(sheet)', 'ui-sheet-in var(--duration-slow) var(--ease-drawer) both'],
    ['enter(drawer)', 'ui-drawer-in var(--duration-slow) var(--ease-drawer) both'],
    ['leave(drawer)', 'ui-drawer-out var(--duration-base) var(--ease-in) both'],
    ['enter(panel)', 'ui-panel-in var(--duration-base) var(--ease-out) both'],
    ['leave(panel)', 'ui-panel-out var(--duration-fast) var(--ease-in) both'],
    ['leave(disclose)', 'ui-disclose-out var(--duration-fast) var(--ease-in-out) both'],
    ['enter(swap)', 'ui-text-swap-in var(--duration-base) var(--ease-out) both'],
    ['leave(swap)', 'ui-text-swap-out var(--duration-fast) var(--ease-out) both'],
    ['leave(pop)', 'ui-pop-out var(--duration-fast) var(--ease-out) both'],
    ['leave(toast)', 'ui-toast-out var(--duration-fast) var(--ease-in) both'],
    ['leave(sheet)', 'ui-sheet-out var(--duration-base) var(--ease-in) both'],
  ])('%s uses tokens for duration and easing', (include, animation) => {
    expect(css(`.a { @include ${include}; }`)).toContain(`animation: ${animation}`);
  });

  it.each([
    'enter(pop)',
    'enter(icon)',
    'enter(digit)',
    'enter(badge)',
    'enter(toast)',
    'enter(sheet)',
    'enter(drawer)',
    'enter(panel)',
    'enter(spinner)',
    'enter(spinner-grow)',
    'enter(swap)',
  ])('%s falls back to a fade in 200 ms under reduced motion', (include) => {
    const reduced = reducedMotionBlock(css(`.a { @include ${include}; }`));
    expect(reduced).toContain('animation: ui-reveal var(--duration-base) var(--ease-out) both');
    expect(reduced).not.toMatch(
      /ui-(pop-in|icon-in|digit-in|badge-in|toast-in|sheet-in|drawer-in|panel-in|spinner-grow)/,
    );
  });

  it.each([
    'leave(pop)',
    'leave(icon)',
    'leave(digit)',
    'leave(toast)',
    'leave(sheet)',
    'leave(drawer)',
    'leave(panel)',
    'leave(spinner-shrink)',
    'leave(swap)',
  ])('%s falls back to a plain fade-out under reduced motion', (include) => {
    const reduced = reducedMotionBlock(css(`.a { @include ${include}; }`));
    expect(reduced).toContain('ui-fade-out');
    expect(reduced).not.toMatch(
      /ui-(pop-out|icon-out|digit-out|toast-out|sheet-out|drawer-out|panel-out|spinner-shrink|text-swap-out)/,
    );
  });

  it('panel slides from the inline end, flips in rtl and has no slide under reduced motion', () => {
    const out = css('.a { @include enter(panel); }');
    expect(out).toContain('.a:dir(rtl)');
    expect(out).toContain('--ui-inline-sign: 1');
    expect(css('@include keyframes;')).toMatch(
      /@keyframes ui-panel-in\s*\{\s*from\s*\{\s*transform: translateX\(calc\(var\(--ui-inline-sign, -1\) \* -100%\)\)/,
    );
    expect(reducedMotionBlock(out)).not.toContain('translate');
  });

  it('presets are finite so animate.leave can finish: no infinite, no loader rotation', () => {
    const presets = ['pop', 'fade', 'toast', 'sheet', 'drawer', 'spinner', 'spinner-grow']
      .map((n) => `.a { @include enter(${n}); }`)
      .concat(
        ['pop', 'fade', 'toast', 'sheet', 'drawer', 'spinner', 'spinner-shrink'].map(
          (n) => `.a { @include leave(${n}); }`,
        ),
      )
      .map(css)
      .join('\n');
    expect(presets).not.toContain('infinite');
    expect(presets).not.toMatch(/ui-spin(?![\w-])/);
  });

  it('loops keep moving slower for loaders and stop for the shimmer', () => {
    expect(reducedMotionBlock(css('.a { @include loop(spin); }'))).toContain(
      'animation-duration: 1.6s',
    );
    expect(reducedMotionBlock(css('.a { @include loop(progress); }'))).toContain(
      'ui-progress 2.4s linear infinite',
    );
    expect(reducedMotionBlock(css('.a { @include loop(shimmer); }'))).toContain('animation: none');
    expect(css('.a { @include loop(wave); }')).toContain('ui-wave-turn 9s linear infinite');
    expect(reducedMotionBlock(css('.a { @include loop(wave); }'))).toContain('animation: none');
  });

  it('only the loaders use linear', () => {
    const nonLoaders = css(
      '.a { @include enter(pop); @include leave(sheet); @include enter(toast); }',
    );
    expect(nonLoaders).not.toContain('linear');
  });

  it('origin falls back to the given value and honours --ui-origin', () => {
    expect(css('.a { @include origin; }')).toContain(
      'transform-origin: var(--ui-origin, top left)',
    );
    expect(css('.a { @include origin(center); }')).toContain('var(--ui-origin, center)');
  });

  it('rejects unknown presets', () => {
    expect(() => css('.a { @include enter(nope); }')).toThrow(/Unknown enter preset/);
    expect(() => css('.a { @include leave(nope); }')).toThrow(/Unknown leave preset/);
    expect(() => css('.a { @include loop(nope); }')).toThrow(/Unknown loop/);
  });

  it('defines every shared keyframe once, with the ui- prefix', () => {
    const out = css('@include keyframes;');
    const names = [...out.matchAll(/@keyframes (\S+)/g)].map((m) => m[1]);
    expect(names).toEqual([
      'ui-pop-in',
      'ui-rise-in',
      'ui-badge-in',
      'ui-disclose-in',
      'ui-disclose-out',
      'ui-pop-out',
      'ui-fade-out',
      'ui-reveal',
      'ui-sheet-in',
      'ui-sheet-out',
      'ui-drawer-in',
      'ui-drawer-out',
      'ui-panel-in',
      'ui-panel-out',
      'ui-toast-in',
      'ui-toast-out',
      'ui-toast-count',
      'ui-icon-in',
      'ui-icon-out',
      'ui-digit-in',
      'ui-digit-out',
      'ui-draw-check',
      'ui-spin',
      'ui-spinner-in',
      'ui-spinner-grow',
      'ui-spinner-out',
      'ui-spinner-shrink',
      'ui-wave-turn',
      'ui-shimmer',
      'ui-progress',
      'ui-ripple-grow',
      'ui-ripple-fade',
      'ui-land',
      'ui-land-ring',
      'ui-flash',
      'ui-suggest-accept',
      'ui-text-swap-in',
      'ui-text-swap-out',
      'ui-shimmer-text',
      'ui-shake',
      'ui-dissolve-word',
    ]);
    expect(out).not.toMatch(/\d+px/);
  });

  it('shimmer-text sweeps a clipped gradient and goes static under reduced motion', () => {
    const out = css('.a { @include shimmer-text; }');
    expect(out).toContain('ui-shimmer-text 1.4s var(--ease-in-out) infinite');
    expect(out).toContain('var(--text-muted) 30%, var(--text) 50%, var(--text-muted) 70%');
    expect(out).toContain('background-clip: text');
    expect(out).toContain('color: var(--text-muted)');
    const reduced = reducedMotionBlock(out);
    expect(reduced).toContain('animation: none');
    expect(reduced).toContain('background: none');
    const custom = css('.a { @include shimmer-text(var(--x), var(--y)); }');
    expect(custom).toContain('var(--x) 30%, var(--y) 50%, var(--x) 70%');
  });

  it('shake runs once at the slow duration and is off under reduced motion', () => {
    const out = css('.a { @include shake; }');
    expect(out).toContain('animation: ui-shake var(--duration-slow) var(--ease-out)');
    expect(out).not.toContain('infinite');
    expect(reducedMotionBlock(out)).toContain('animation: none');
  });

  it('landed drops the card in with the spring and fades the sage ring, staggered by --ui-land-delay', () => {
    const out = css('.a { @include landed; }');
    expect(out).toContain(
      'ui-land var(--duration-slow) var(--ease-spring) var(--ui-land-delay, 0s) both',
    );
    expect(out).toContain('ui-land-ring 1.8s var(--ease-out) var(--ui-land-delay, 0s) both');
    expect(out).not.toContain('infinite');
  });

  it('landed keeps only a fade and the ring under reduced motion', () => {
    const reduced = reducedMotionBlock(css('.a { @include landed; }'));
    expect(reduced).toContain('ui-reveal var(--duration-base)');
    expect(reduced).toContain('ui-land-ring');
    expect(reduced).not.toMatch(/(^|[\s,])ui-land\s/);
  });

  it('flash fades the sage over the landing ring duration, once, and does nothing under reduced motion', () => {
    const out = css('.a { @include flash; }');
    expect(out).toContain('ui-flash 1.8s var(--ease-out) both');
    expect(out).not.toContain('infinite');
    expect(reducedMotionBlock(out)).toContain('animation: none');
  });
});

describe('overlay mixins', () => {
  it('popover is the floating surface: surface, border, radius-md and shadow-popover', () => {
    const output = css('.p { @include popover; }');
    expect(output).toContain('background: var(--surface)');
    expect(output).toContain('border: 1px solid var(--border)');
    expect(output).toContain('border-radius: var(--radius-md)');
    expect(output).toContain('box-shadow: var(--shadow-popover)');
  });

  it('layers stack float < dialog < menu < toast < tooltip', () => {
    const output = css('@include overlay-layers;');
    const z = (name: string) =>
      Number(
        new RegExp(`ui-overlay-layer--${name}\\s*\\{\\s*z-index:\\s*(\\d+)`).exec(output)?.[1],
      );
    expect(z('float')).toBeLessThan(z('dialog'));
    expect(z('dialog')).toBeLessThan(z('menu'));
    expect(z('menu')).toBeLessThan(z('toast'));
    expect(z('toast')).toBeLessThan(z('tooltip'));
  });

  it('passthrough panes out-rank the CDK pane rule (two classes, pointer-events none)', () => {
    const output = css('@include overlay-passthrough;');
    expect(output).toMatch(
      /\.cdk-overlay-pane\.ui-overlay-pane--passthrough\s*\{\s*pointer-events:\s*none/,
    );
  });
});

/** Reads a hex custom property from the `@mixin light` / `@mixin dark` output. */
function tokenHex(theme: 'light' | 'dark', name: string): string {
  const out = css(`:root { @include ${theme}; }`);
  const match = new RegExp(`--${name}:\\s*(#[0-9a-f]{3,6})`).exec(out);
  if (!match) {
    throw new Error(`token --${name} not found in ${theme}`);
  }
  return match[1];
}

function luminance(hex: string): number {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** `color-mix(in srgb, a p, b)`: the sRGB channels mixed linearly, as the browser does. */
function mixHex(a: string, b: string, p: number): string {
  const channels = (hex: string): number[] => {
    const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
    return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16));
  };
  const [ca, cb] = [channels(a), channels(b)];
  return `#${ca
    .map((value, i) =>
      Math.round(value * p + (cb[i] ?? 0) * (1 - p))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('float-surface and glass-button mixins (Shelf)', () => {
  it('float-surface is a solid surface with the line-strong edge and shadow-l2, no blur', () => {
    const out = css('.g { @include float-surface; }');
    expect(out).toContain('background: var(--surface)');
    expect(out).toContain('border: 1px solid var(--glass-line)');
    expect(out).toContain('box-shadow: var(--shadow-l2)');
    expect(out).not.toContain('backdrop-filter');
  });

  it('float-bar is the same surface and edge with the short shadow-bar', () => {
    const out = css('.g { @include float-bar; }');
    expect(out).toContain('background: var(--surface)');
    expect(out).toContain('border: 1px solid var(--glass-line)');
    expect(out).toContain('box-shadow: var(--shadow-bar)');
    expect(out).not.toContain('shadow-l2');
  });

  it('glass-button blurs 10px only where supported, none under reduced motion', () => {
    const out = css('.g { @include glass-button; }');
    expect(out).toContain('background: var(--glass)');
    expect(out).toMatch(/@supports \(backdrop-filter: blur\(1px\)\)/);
    expect(out).toContain('backdrop-filter: blur(0.625rem)');
    expect(reducedMotionBlock(out)).toContain('backdrop-filter: none');
  });

  it('float-utility defines the global .ui-float class', () => {
    expect(css('@include float-utility;')).toMatch(/\.ui-float \{[^}]*var\(--surface\)/);
  });
});

const FOLDER_COLOURS = ['graphite', 'sage', 'ocean', 'plum', 'clay', 'amber', 'rose', 'teal'];

describe('folder colour contrast (WCAG AA 4.5:1)', () => {
  it.each(['light', 'dark'] as const)('every glyph holds on its tile in %s', (theme) => {
    for (const colour of FOLDER_COLOURS) {
      const ratio = contrast(
        tokenHex(theme, `folder-${colour}`),
        tokenHex(theme, `folder-${colour}-bg`),
      );
      expect(ratio, `${theme} ${colour}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('folder open tones (author, Dec 3)', () => {
  it('keeps text 4.5:1 on every light open tone and on the plain open row', () => {
    for (const colour of FOLDER_COLOURS) {
      const ratio = contrast(tokenHex('light', 'text'), tokenHex('light', `folder-${colour}-open`));
      expect(ratio, colour).toBeGreaterThanOrEqual(4.5);
    }
    expect(tokenHex('light', 'row-current')).toBe('#e3e3e6');
    expect(contrast(tokenHex('light', 'text'), '#e3e3e6')).toBeGreaterThanOrEqual(4.5);
  });

  it.each(FOLDER_COLOURS)('dark %s open tone is the tile deepened with 6%% of the ink', (name) => {
    const out = css(':root { @include dark; }');
    expect(out).toContain(
      `--folder-${name}-open: color-mix(in srgb, var(--folder-${name}-bg), var(--folder-${name}) 6%)`,
    );
  });

  it('dark plain open row is pick', () => {
    expect(css(':root { @include dark; }')).toContain('--row-current: var(--pick)');
  });
});

describe('empty-state scenes (no disc)', () => {
  it('draws the scene edges and key shapes at 3:1 on the page and the surface (WCAG 1.4.11)', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const ground of ['bg', 'surface']) {
        for (const edge of ['ai', 'primary']) {
          const ratio = contrast(tokenHex(theme, edge), tokenHex(theme, ground));
          expect(ratio, `${theme} ${edge} on ${ground}`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('has no illustration disc token any more', () => {
    for (const theme of ['light', 'dark'] as const) {
      expect(css(`:root { @include ${theme}; }`)).not.toContain('--illustration-disc');
    }
  });
});

describe('text-muted contrast (WCAG AA 4.5:1)', () => {
  it.each(['light', 'dark'] as const)('holds on every surface in %s', (theme) => {
    expect(tokenHex(theme, 'text-muted')).toBe(theme === 'light' ? '#6b6b70' : '#a3a3aa');
    for (const surface of ['bg', 'surface', 'surface-hover', 'surface-pressed', 'accent-bg']) {
      const ratio = contrast(tokenHex(theme, 'text-muted'), tokenHex(theme, surface));
      expect(ratio, `${theme} ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('AI tokens contrast', () => {
  it.each(['light', 'dark'] as const)('ai text-grade on bg, surface and ai-bg in %s', (theme) => {
    expect(tokenHex(theme, 'ai')).toBe(theme === 'light' ? '#4a6c06' : '#8fbf93');
    for (const surface of ['bg', 'surface', 'ai-bg']) {
      const ratio = contrast(tokenHex(theme, 'ai'), tokenHex(theme, surface));
      expect(ratio, `${theme} ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['light', 'dark'] as const)(
    'ai-fill (the "Fill in with AI" button) keeps the label 4.5:1 and the spark 3:1 in %s',
    (theme) => {
      const out = css(`:root { @include ${theme}; }`);
      const steps = { 'ai-fill': 24, 'ai-fill-hover': 30, 'ai-fill-pressed': 36 } as const;
      for (const [name, percent] of Object.entries(steps)) {
        expect(out).toContain(
          `--${name}: color-mix(in srgb, var(--ai) ${percent}%, var(--surface))`,
        );
        const fill = mixHex(tokenHex(theme, 'ai'), tokenHex(theme, 'surface'), percent / 100);
        expect(
          contrast(tokenHex(theme, 'text'), fill),
          `${theme} label on ${name}`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(tokenHex(theme, 'ai'), fill),
          `${theme} spark on ${name}`,
        ).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it.each(['light', 'dark'] as const)('ai-line keeps 3:1 on bg and surface in %s', (theme) => {
    for (const surface of ['bg', 'surface']) {
      const ratio = contrast(tokenHex(theme, 'ai-line'), tokenHex(theme, surface));
      expect(ratio, `${theme} ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('highlight mark contrast (WCAG AA 4.5:1)', () => {
  it.each(['light', 'dark'] as const)('highlight-text on highlight-bg holds in %s', (theme) => {
    const ratio = contrast(tokenHex(theme, 'highlight-text'), tokenHex(theme, 'highlight-bg'));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    // Documented in libs/ui/CLAUDE.md and BRAND.md (light 9.4:1, dark 6.9:1).
    expect(ratio).toBeGreaterThan(theme === 'light' ? 9 : 6.5);
  });

  it.each(['light', 'dark'] as const)(
    'the mark stands out from the row backgrounds in %s',
    (theme) => {
      for (const row of ['surface', 'surface-hover', 'accent-bg']) {
        expect(tokenHex(theme, 'highlight-bg'), `${theme} ${row}`).not.toBe(tokenHex(theme, row));
      }
    },
  );
});

describe('themes', () => {
  it('global.scss defines a [data-theme] selector for every THEME value', () => {
    const output = compile(resolve(STYLES_DIR, 'global.scss'), {
      loadPaths: [resolve(STYLES_DIR, '../../../../node_modules')],
    }).css;
    for (const theme of Object.values(THEME)) {
      expect(output).toContain(`[${THEME_ATTRIBUTE}=${theme}]`);
    }
  });

  it('global.scss lifts every dialog and sheet above the on-screen keyboard', () => {
    const output = compile(resolve(STYLES_DIR, 'global.scss'), {
      loadPaths: [resolve(STYLES_DIR, '../../../../node_modules')],
    }).css;
    expect(output).toMatch(
      /\.cdk-global-overlay-wrapper\.ui-overlay-layer--dialog\s*\{[^}]*padding-block-end: var\(--ui-keyboard-inset, 0\)/,
    );
  });

  it('global.scss defines the Custom theme rules on the attributes ThemeService sets', () => {
    const output = compile(resolve(STYLES_DIR, 'global.scss'), {
      loadPaths: [resolve(STYLES_DIR, '../../../../node_modules')],
    }).css;
    const custom = `[${THEME_ATTRIBUTE}=${THEME_CUSTOM}]`;
    expect(output).toContain(`${custom}[${CUSTOM_THEME_ATTRIBUTE.Base}=dark]`);
    expect(output).toContain(
      `${custom}[${CUSTOM_THEME_ATTRIBUTE.Base}=light][${CUSTOM_THEME_ATTRIBUTE.Accent}=ocean]`,
    );
    expect(output).toContain(
      `${custom}[${CUSTOM_THEME_ATTRIBUTE.Base}=dark][${CUSTOM_THEME_ATTRIBUTE.Background}=ink]`,
    );
    expect(output).toContain(`${custom}[${CUSTOM_THEME_ATTRIBUTE.Corners}=square]`);
  });
});

describe('reduced-motion mixin and the Animations setting', () => {
  const reduced = `[${MOTION_ATTRIBUTE}=${MOTION_REDUCED}]`;

  it('applies under the media query and under html[data-motion=reduced], in global and component styles', () => {
    const out = css('.a { transition: x; @include reduced-motion { transition: none; } }');
    expect(reducedMotionBlock(out)).toContain('transition: none');
    expect(out).toMatch(
      new RegExp(`:root\\[${MOTION_ATTRIBUTE}=${MOTION_REDUCED}\\] \\.a \\{\\s*transition: none;`),
    );
    expect(out).toContain(`:host-context(${reduced}) .a {`);
  });

  it('works at the top level of a stylesheet', () => {
    const out = css('@include reduced-motion { .b { animation: none; } }');
    expect(out).toContain(`:root${reduced} .b`);
    expect(out).toContain(`:host-context(${reduced}) .b`);
  });

  it('survives Angular emulated encapsulation for plain, :host and nested selectors', () => {
    const out = encapsulateStyle(
      css(
        ':host { @include reduced-motion { a: 1; } } .c { @include reduced-motion { &:active { b: 2; } } } @include reduced-motion { :host, .d { c: 3; } }',
      ),
      'c0',
    );
    expect(out).toContain(`${reduced}   [_nghost-c0]`);
    expect(out).toMatch(
      new RegExp(
        `\\[${MOTION_ATTRIBUTE}=${MOTION_REDUCED}\\]\\s+\\[_nghost-c0\\]\\s+\\.c\\[_ngcontent-c0\\]:active`,
      ),
    );
    expect(out).toMatch(new RegExp(`\\.d\\[_ngcontent-c0\\]`));
    expect(out).not.toContain(':host');
  });
});

describe('appearance layout attributes (#285)', () => {
  const globalCss = (): string =>
    compile(resolve(STYLES_DIR, 'global.scss'), {
      loadPaths: [resolve(STYLES_DIR, '../../../../node_modules')],
    }).css;

  /** The declarations of the first rule whose selector is exactly `selector`. */
  function rule(output: string, selector: string): string {
    const at = output.indexOf(`${selector} {`);
    expect(at, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
    const open = output.indexOf('{', at);
    return output.slice(open + 1, output.indexOf('}', open));
  }

  it('scales the root font size for every text size but the default', () => {
    const out = globalCss();
    const size = (value: string) => rule(out, `:root[${LAYOUT_ATTRIBUTE.TextSize}=${value}]`);
    expect(size('s')).toContain('--text-scale: 0.9');
    expect(size('l')).toContain('--text-scale: 1.125');
    expect(size('xl')).toContain('--text-scale: 1.25');
    expect(out).not.toContain(`[${LAYOUT_ATTRIBUTE.TextSize}=m]`);
  });

  it('multiplies the text size on the root base, which steps up on very wide viewports (#352)', () => {
    const out = globalCss();
    expect(out).toContain('font-size: calc(var(--root-base) * var(--text-scale))');
    const base = (min: number) => rule(out, `@media (width >= ${min}em) {\n  html`);
    expect(out).not.toContain('@media (width >= 160em)');
    expect(base(200)).toContain('--root-base: 112.5%');
    expect(base(240)).toContain('--root-base: 145%');
    expect(base(320)).toContain('--root-base: 175%');
  });

  it('swaps --font-sans for the system and the readable font', () => {
    const out = globalCss();
    expect(rule(out, `[${LAYOUT_ATTRIBUTE.Font}=system]`)).toContain('--font-sans: system-ui');
    expect(rule(out, `[${LAYOUT_ATTRIBUTE.Font}=readable]`)).toContain(
      "--font-sans: 'Atkinson Hyperlegible'",
    );
  });

  it('has comfortable density tokens on :root and tighter ones under compact', () => {
    const out = globalCss();
    const root = out.slice(out.indexOf(':root {'));
    for (const token of ['card-padding', 'card-gap', 'feed-gap', 'row-padding']) {
      expect(root).toContain(`--density-${token}:`);
      expect(rule(out, `[${LAYOUT_ATTRIBUTE.Density}=compact]`)).toContain(`--density-${token}:`);
    }
    expect(rule(out, `[${LAYOUT_ATTRIBUTE.Density}=compact]`)).toContain(
      '--density-feed-gap: var(--space-2)',
    );
  });

  it('lets ui-card shrink or drop its image area on the preview attribute', () => {
    const card = compileScss('lib/components/card/card.component.scss');
    expect(card).toMatch(
      /:host-context\(\[data-card-preview=small\]\) \.ui-card__media \{\s*aspect-ratio: 32 ?\/ ?9;/,
    );
    expect(card).toMatch(
      /:host-context\(\[data-card-preview=off\]\) \.ui-card__media \{\s*display: none;/,
    );
    expect(card).toContain('padding: var(--density-card-padding)');
  });
});

describe('scroll-fade (#352)', () => {
  const output = css('.area { overflow-y: auto; @include scroll-fade(var(--surface)); }');

  it('draws non-interactive sticky overlays from the given colour, never a mask', () => {
    expect(output).toMatch(/\.area::before,\s*\.area::after\s*\{[^}]*position: sticky/);
    expect(output).toMatch(/\.area::before,\s*\.area::after\s*\{[^}]*pointer-events: none/);
    expect(output).toContain('linear-gradient(to bottom, var(--surface), transparent)');
    expect(output).toContain('linear-gradient(to top, var(--surface), transparent)');
    expect(output).not.toMatch(/mask/);
  });

  it('draws each fade only under the attribute the uiScrollFade directive sets', () => {
    expect(output).toMatch(/\.area::before,\s*\.area::after\s*\{[^}]*opacity: 0/);
    expect(output).toMatch(/\.area\[data-scroll-top\]::before\s*\{[^}]*opacity: 1/);
    expect(output).toMatch(/\.area\[data-scroll-bottom\]::after\s*\{[^}]*opacity: 1/);
    expect(output).not.toContain('animation-timeline');
    expect(output).not.toContain('@supports');
  });

  it('fades with a short opacity transition, none under reduced motion', () => {
    expect(output).toMatch(
      /\.area::before,\s*\.area::after\s*\{[^}]*transition: opacity var\(--duration-fast\)/,
    );
    expect(output).toContain('prefers-reduced-motion');
    expect(output).toMatch(/transition: none/);
    expect(output).toMatch(/\.area::before\s*\{[^}]*margin-block-end: calc\(1\.5rem \* -1\)/);
    expect(output).toMatch(/\.area::after\s*\{[^}]*margin-block-start: calc\(1\.5rem \* -1\)/);
  });

  it('sits flush with a padded area through $inset-start / $inset-end', () => {
    const padded = css(
      '.feed { padding: 4px; overflow-y: auto; @include scroll-fade(var(--bg), $inset-start: -0.25rem, $inset-end: -1rem); }',
    );
    expect(padded).toMatch(/\.feed::before\s*\{[^}]*inset-block-start: -0\.25rem/);
    expect(padded).toMatch(/\.feed::after\s*\{[^}]*inset-block-end: -1rem/);
  });

  it('draws only the top fade with $bottom: false', () => {
    const top = css('.feed { overflow-y: auto; @include scroll-fade(var(--bg), $bottom: false); }');
    expect(top).toContain('.feed::before');
    expect(top).not.toContain('.feed::after');
    expect(top).not.toContain('data-scroll-bottom');
  });
});

describe('Shelf tokens (ADR 0061)', () => {
  const SHELF = [
    'canvas',
    'sidebar',
    'pick',
    'fill',
    'fill-hover',
    'line',
    'line-strong',
    'sep',
    'note-text',
    'star',
    'glass',
    'on-glass',
    'toggle-off',
    'wave-1',
    'wave-2',
    'wave-3',
    'wave-4',
    'shadow-hover',
    'shadow-l2',
    'shadow-l3',
  ];

  it.each(['light', 'dark'] as const)('defines every Shelf colour token in %s', (theme) => {
    const out = css(`:root { @include ${theme}; }`);
    for (const name of SHELF) {
      expect(out, `${theme} --${name}`).toMatch(new RegExp(`--${name}:`));
    }
  });

  it('uses the Shelf canvases and the graphite accent', () => {
    expect(tokenHex('light', 'bg')).toBe('#fff');
    expect(tokenHex('dark', 'bg')).toBe('#19191c');
    expect(tokenHex('light', 'accent')).toBe('#1c1c1f');
    expect(tokenHex('dark', 'accent')).toBe('#ececee');
  });

  it('note text keeps 4.5:1 on the note tint in both themes', () => {
    for (const theme of ['light', 'dark'] as const) {
      const ratio = contrast(tokenHex(theme, 'note-text'), tokenHex(theme, 'ai-bg'));
      expect(ratio, theme).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('defines the Shelf radii and sizes in rem', () => {
    const out = css(':root { @include scale; }');
    expect(out).toContain('--radius-xs: 0.25rem');
    expect(out).toContain('--radius-sm: 0.625rem');
    expect(out).toContain('--radius-md: 0.75rem');
    expect(out).toContain('--radius-card: 1rem');
    expect(out).toContain('--sidebar-width: 15rem');
    expect(out).toMatch(/--font-sans:\s*'Hanken Grotesk'/);
  });
});
