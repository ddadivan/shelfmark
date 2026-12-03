import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../colour-contrast/colour-contrast';
import { folderColourShades } from './folder-colour';

describe('folderColourShades', () => {
  it.each(['#3a7bd5', '#ffd700', '#000000', '#ffffff', '#e5484d', '#7a4b8a'])(
    'draws %s with a readable glyph on its tile on both bases',
    (hex) => {
      const shades = folderColourShades(hex);
      expect(shades).not.toBeNull();
      for (const shade of [shades?.light, shades?.dark]) {
        expect(contrastRatio(shade?.glyph ?? '', shade?.tile ?? '')).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(['#3a7bd5', '#ffd700', '#000000', '#e5484d'])(
    'draws %s open row as a light pastel that keeps the text readable, deeper than its tile in dark',
    (hex) => {
      const shades = folderColourShades(hex);
      expect(contrastRatio('#1c1c1f', shades?.light.open ?? '')).toBeGreaterThanOrEqual(4.5);
      expect(shades?.light.open).not.toBe(shades?.light.tile);
      expect(shades?.dark.open).not.toBe(shades?.dark.tile);
      expect(contrastRatio('#f4f4f6', shades?.dark.open ?? '')).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('is null for anything that is not #rrggbb', () => {
    expect(folderColourShades('sage')).toBeNull();
    expect(folderColourShades('#fff')).toBeNull();
  });
});
