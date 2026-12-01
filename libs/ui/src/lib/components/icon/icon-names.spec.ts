import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ICON_NAMES_16 } from './models/icon-names-16.const';
import { ICON_NAMES } from './models/icon-names.const';

// The unit-test builder bundles specs, so `import.meta.url` / `__dirname` no longer point at
// the source folder; Nx runs executors from the workspace root.
const ROOT = process.cwd();
const SPRITE_PATH = resolve(ROOT, 'libs/ui/src/assets/icons/sprite.svg');
const SOURCES_DIR = resolve(ROOT, 'libs/ui/src/icons');
const SOURCES_16_DIR = resolve(SOURCES_DIR, '16');
const DESIGN_DIR = resolve(ROOT, 'docs/design/assets/icons');

/** Brand marks: the only symbols that may carry `fill`, and not part of the design set. */
const PROVIDER_ICONS = ['google', 'github'];
/** Keyboard key glyphs drawn for this app (no design file; the fonts have no such glyphs). */
const KEY_ICONS = ['key-command', 'key-enter', 'key-option', 'key-shift'];
/**
 * Other glyphs drawn for this app where the design set has none: the video play button (#270), the
 * sidebar / card pin and the folder topic glyphs of the Main mockup (#312), the speech bubble of
 * "Send feedback" (#315).
 */
const APP_ICONS = [
  // Shelf (ADR 0061): the filled folder glyph of sidebar rows and card meta, the tag row's hash.
  'folder-filled',
  'hash',
  // Shelf Link page: "Wider preview" (two edge bars with a left-right arrow between them).
  'widen',
  // Reader next (ADR 0063): the highlighter, the mark of a highlight on cards and in the toolbar.
  'marker',
  // Reader next: the Notebook panel toggle (panel-right stays the Details panel's).
  'panel-notebook',
  // Shelf: the library's Filter… item (three lines, shortest last).
  'filter',
  // The Masonry view of the library feed (Shelf, ADR 0061).
  'masonry',
  // The Headlines view of the library feed (Shelf LinkRow, four lines).
  'lines',
  // Shelf Link page: Reading settings and the Reader notice (two letters T, large and small).
  'text-size',
  // Shelf Reading settings: the smaller / larger text buttons around the size slider (a letter A).
  'letter-a',
  // Folder icons added in #335 (food, sport, travel, money, music, home, health, kids, pets, ...).
  'ball',
  // The reminder chip and the Reminders entry (#275).
  'bell',
  'bike',
  'book',
  'bulb',
  'calendar',
  'camera',
  'columns',
  'car',
  'chart',
  'cloud',
  'coffee',
  'dumbbell',
  'film',
  'flag',
  'gamepad',
  'gift',
  'globe',
  'hammer',
  'health',
  'heart',
  'home',
  'kids',
  'leaf',
  'map-pin',
  'mountain',
  'music',
  'palette',
  'paw',
  'plane',
  'rocket',
  'shopping-bag',
  'tree',
  'trophy',
  'umbrella',
  'utensils',
  'wallet',
  // Folder icons added in #350.
  'newspaper',
  'backpack',
  'palm',
  'guitar',
  'laptop',
  'lock',
  'briefcase',
  'code',
  'cooking-pot',
  'graduation-cap',
  'message',
  'pin',
  'pin-off',
  'play',
  // The video mark over a card preview: a plain triangle (the circled play read as a checkbox).
  'play-filled',
  'shirt',
  'swap',
  // The AI mark (#476).
  'spark',
  // The send button of the Ask composer (#507).
  'arrow-up',
  // The drop zone of the bookmarks import (#387).
  'upload',
  // Link kinds of the new view dialog and Edit link (#537): podcast, document, app.
  'file',
  'mic',
  'smartphone',
  // The link preview split view (#553): preview, wider / narrower panel, show sidebar, site blocks previews.
  'chevron-up',
  'collapse',
  'expand',
  'eye',
  'frame-off',
  'sidebar',
  // Shelf Today (the sidebar row and the phone tab): a clock in a turning arrow.
  'history',
];

const sprite = readFileSync(SPRITE_PATH, 'utf8');

/** The drawing inside a source `<svg>`, with the root element and root-level `fill` removed. */
function inner(svg: string): string {
  return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
}

function symbol(name: string): string {
  return sprite.match(new RegExp(`<symbol id="sm-${name}"[^>]*>([\\s\\S]*?)</symbol>`))?.[1] ?? '';
}

describe('ICON_NAMES', () => {
  it('matches the symbol ids of the sprite exactly, sorted', () => {
    const ids = [...sprite.matchAll(/<symbol id="sm-([a-z0-9-]+)"/g)]
      .map((m) => m[1])
      .filter((id) => !id.endsWith('-16'));

    expect([...ICON_NAMES]).toEqual(ids);
    expect([...ICON_NAMES]).toEqual([...ICON_NAMES].sort());
  });

  it('has one source file per icon and no duplicates', () => {
    const files = readdirSync(SOURCES_DIR)
      .filter((file) => file.endsWith('.svg'))
      .map((file) => file.slice(0, -4))
      .sort();

    expect(files).toEqual([...ICON_NAMES]);
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
  });

  it('has the 44 design icons, the 2 brand marks, the key glyphs and the app glyphs', () => {
    expect(ICON_NAMES).toHaveLength(
      44 + PROVIDER_ICONS.length + KEY_ICONS.length + APP_ICONS.length,
    );
  });

  it('keeps the sprite free of stroke, styles and active content', () => {
    expect(sprite).not.toContain('stroke');
    expect(sprite).not.toContain('style=');
    expect(sprite).not.toContain('<script');
    expect(sprite).not.toContain('<foreignObject');
    expect(sprite).not.toContain('href=');
  });

  it('draws every symbol on the 24px grid, and the -16 symbols on the 16px grid', () => {
    expect(sprite.match(/<symbol /g)).toHaveLength(ICON_NAMES.length + ICON_NAMES_16.length);
    expect(sprite.match(/<symbol id="sm-[a-z0-9-]+" viewBox="0 0 24 24">/g)).toHaveLength(
      ICON_NAMES.length,
    );
    expect(sprite.match(/<symbol id="sm-[a-z0-9-]+-16" viewBox="0 0 16 16">/g)).toHaveLength(
      ICON_NAMES_16.length,
    );
  });

  it('keeps the generated files in sync with the sources (scripts/build-icon-sprite.mjs --check)', () => {
    expect(() =>
      execFileSync('node', [resolve(ROOT, 'scripts/build-icon-sprite.mjs'), '--check'], {
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });
});

describe('16px variants', () => {
  it('has one 16px source per ICON_NAMES_16 entry, each paired with a 24px source', () => {
    const files = readdirSync(SOURCES_16_DIR)
      .filter((file) => file.endsWith('.svg'))
      .map((file) => file.slice(0, -4))
      .sort();

    expect(files).toEqual([...ICON_NAMES_16]);
    for (const name of ICON_NAMES_16) {
      expect(ICON_NAMES as readonly string[], name).toContain(name);
    }
  });

  it('keeps the brand marks on the 24px grid only', () => {
    for (const name of PROVIDER_ICONS) {
      expect(ICON_NAMES_16 as readonly string[]).not.toContain(name);
    }
  });

  it.each([...ICON_NAMES_16])('%s-16 is a filled shape without colour', (name) => {
    const drawing = symbol(`${name}-16`);

    expect(drawing).toMatch(/^<path /);
    expect(drawing).not.toContain('fill="');
  });
});

describe('design parity', () => {
  const designFiles = readdirSync(DESIGN_DIR).filter((file) => /^sm-.+\.svg$/.test(file));

  it('covers every design icon', () => {
    expect(designFiles).toHaveLength(44);
  });

  it.each(designFiles)('%s is drawn exactly like its sprite symbol', (file) => {
    const name = file.slice(3, -4);
    const design = inner(readFileSync(resolve(DESIGN_DIR, file), 'utf8'));

    expect(symbol(name)).toBe(design);
    expect(inner(readFileSync(resolve(SOURCES_DIR, `${name}.svg`), 'utf8'))).toBe(design);
  });
});

describe('brand marks and key glyphs', () => {
  it('draws GitHub in currentColor and Google with its own fixed brand colours', () => {
    expect(symbol('github')).not.toContain('fill=');
    expect(symbol('google').match(/fill="#[0-9A-F]{6}"/g)).toHaveLength(4);
  });

  it('allows fill on the brand marks only', () => {
    for (const name of ICON_NAMES.filter((n) => !PROVIDER_ICONS.includes(n))) {
      expect(symbol(name), name).not.toContain('fill="');
    }
  });

  it.each([...KEY_ICONS, ...APP_ICONS])('%s is a filled shape without colour', (name) => {
    expect(symbol(name)).toMatch(/^<path /);
    expect(symbol(name)).not.toContain('fill="');
  });
});

describe('panel-notebook', () => {
  /** The divider's centre as a share of the frame's width (3.5 to 20.5 at 24px, 2.75 to 13.25 at 16px). */
  const share = (x: number, from: number, to: number): number => (x - from) / (to - from);

  it('has its divider at the same place on the 24px and 16px grids, left of panel-right', () => {
    const at24 = share(14.5, 3.5, 20.5);
    const at16 = share((8.75 + 10.25) / 2, 2.75, 13.25);
    expect(Math.abs(at24 - at16)).toBeLessThan(0.02);
    expect(at16).toBeLessThan(share(15, 3.5, 20.5));
    const sprite = readFileSync(SPRITE_PATH, 'utf8');
    expect(sprite).toContain('id="sm-panel-notebook-16"');
    expect(readFileSync(resolve(SOURCES_16_DIR, 'panel-notebook.svg'), 'utf8')).toContain(
      'M10.25 2.75L10.25 13.25',
    );
  });
});
