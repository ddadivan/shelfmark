import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The file the boot overlay and the in-app skeletons read their per-width heights from. */
const TABLES_FILE = 'apps/web/src/_skeleton-heights.scss';

function tablesSource(): string {
  let directory = process.cwd();
  for (;;) {
    const candidate = join(directory, TABLES_FILE);
    if (existsSync(candidate)) {
      return readFileSync(candidate, 'utf8');
    }
    const parent = dirname(directory);
    if (parent === directory) {
      throw new Error(`${TABLES_FILE} not found above ${process.cwd()}`);
    }
    directory = parent;
  }
}

/** One row of a table: where it starts (px of width) and the numbers of its heights. */
export interface TableRow {
  min: number;
  /** The first list of heights (the sections, or the AI rows). */
  heights: Array<number | null>;
}

/**
 * The rows of `$<name>: ( (min, (heights...)), ... );` in `_skeleton-heights.scss`; a row without
 * heights (`null`) ends the table and has an empty list. The test sets the window to the edges of
 * these rows, so it follows the table whenever it is measured again.
 */
export function tableRows(name: string): TableRow[] {
  const table = new RegExp(`^\\$${name}: \\(\\n([\\s\\S]*?)\\n\\);`, 'm').exec(tablesSource());
  if (!table) {
    throw new Error(`$${name} not found in ${TABLES_FILE}`);
  }
  const rows: TableRow[] = [];
  for (const line of table[1].split('\n')) {
    const row = /^\s*\((\d+), (?:\(([^)]*)\)|null)/.exec(line);
    if (row) {
      rows.push({
        min: Number(row[1]),
        heights: row[2]
          ? row[2].split(',').map((part) => (part.trim() === 'null' ? null : Number(part)))
          : [],
      });
    }
  }
  return rows;
}

/** The widths to test for a table: each row's start and the width just before it (from 360px). */
export function edgeWidths(rows: readonly TableRow[], from = 360): number[] {
  const widths = new Set<number>();
  for (const row of rows) {
    for (const width of [row.min - 1, row.min]) {
      if (width >= from) {
        widths.add(width);
      }
    }
  }
  return [...widths].sort((a, b) => a - b);
}

/** The ranges `[min, max)` of `$revisit-narrow` (and `-coarse`): where a Revisit card's title wraps. */
export function narrowRanges(name: 'revisit-narrow' | 'revisit-narrow-coarse'): number[][] {
  const table = new RegExp(`^\\$${name}: \\((.*)\\);`, 'm').exec(tablesSource());
  if (!table) {
    throw new Error(`$${name} not found in ${TABLES_FILE}`);
  }
  return [...table[1].matchAll(/\((\d+), (\d+)\)/g)].map((match) => [
    Number(match[1]),
    Number(match[2]),
  ]);
}
