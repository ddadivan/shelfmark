/** The tile and glyph colours of an own folder colour on one theme base. */
export interface FolderColourShade {
  readonly tile: string;
  readonly glyph: string;
  /** The fill of the open sidebar row: a saturated light pastel (light) or the tile deepened with 6% of the glyph (dark). */
  readonly open: string;
}
