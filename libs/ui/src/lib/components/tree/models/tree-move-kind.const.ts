/** What a release would do: nest into a folder, land between rows, or nothing (a refused row). */
export const TREE_MOVE_KIND = {
  Into: 'into',
  Between: 'between',
  Refused: 'refused',
} as const;
