/**
 * A folder colour as CSS values for a stylesheet (#418): `ink` is the glyph colour (4.5:1 on
 * `tint` and on the page), `tint` the tile colour, `open` the open row's fill; both follow the theme by themselves.
 */
export interface FolderColourTokens {
  readonly ink: string;
  readonly tint: string;
  /** The fill of the open sidebar row of this colour (a cleaner, stronger pastel than `tint`). */
  readonly open: string;
}
