import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { vector } from '@electric-sql/pglite-pgvector';
import { migrationFiles } from './migration-files';

/** Environment variable that carries the template path from the global setup to the workers. */
export const PGLITE_TEMPLATE_ENV = 'SHELFMARK_PGLITE_TEMPLATE';

/** A template that does not load in this time is abandoned for the slow path. */
export const PGLITE_TEMPLATE_GUARD_MS = 30_000;

const CACHE_DIR = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'node_modules',
  '.cache',
  'shelfmark-api-pglite',
);

/** Extensions every test database loads (the migrations run `CREATE EXTENSION` for both). */
export const PGLITE_EXTENSIONS = { pg_trgm, vector };

/** Hash of everything the template depends on: migration names and contents, PGlite version. */
export function templateKey(files: string[] = migrationFiles()): string {
  const hash = createHash('sha256');
  const pgliteVersion = (
    JSON.parse(
      readFileSync(
        join(
          import.meta.dirname,
          '..',
          '..',
          '..',
          'node_modules',
          '@electric-sql',
          'pglite',
          'package.json',
        ),
        'utf8',
      ),
    ) as { version: string }
  ).version;
  hash.update(pgliteVersion);
  for (const file of files)
    hash.update(file.split('/').slice(-2)[0] ?? '').update(readFileSync(file));
  return hash.digest('hex').slice(0, 16);
}

export function templatePath(key: string = templateKey()): string {
  return join(CACHE_DIR, `template-${key}.tar`);
}

/** Migrates one PGlite, dumps its data directory and writes it atomically. */
export async function buildTemplate(path: string): Promise<void> {
  const db = await PGlite.create({ extensions: PGLITE_EXTENSIONS });
  try {
    for (const file of migrationFiles()) await db.exec(readFileSync(file, 'utf8'));
    await db.exec('CHECKPOINT');
    const dump = await db.dumpDataDir('none');
    mkdirSync(CACHE_DIR, { recursive: true });
    const temp = `${path}.${process.pid}.tmp`;
    writeFileSync(temp, Buffer.from(await dump.arrayBuffer()));
    renameSync(temp, path);
  } finally {
    await db.close();
  }
}

/** Opens a fresh database from the template, or `null` when it is missing, broken or too slow. */
export async function openFromTemplate(): Promise<PGlite | null> {
  const path = process.env[PGLITE_TEMPLATE_ENV];
  if (!path || !existsSync(path)) return null;
  let timer: NodeJS.Timeout | undefined;
  try {
    const loadDataDir = new Blob([readFileSync(path)]);
    const guard = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), PGLITE_TEMPLATE_GUARD_MS);
    });
    return await Promise.race([
      PGlite.create({ loadDataDir, extensions: PGLITE_EXTENSIONS }),
      guard,
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
