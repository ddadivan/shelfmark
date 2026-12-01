import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { migrationFiles } from './migration-files';
import { openFromTemplate, PGLITE_EXTENSIONS } from './pglite-template';
import { ExchangeSocketServer } from './exchange-socket-server';
import { PrismaService } from '../src/prisma/prisma.service';
import type { TestDatabase } from './models/test-database.interface';

export { migrationFiles };

const LOOPBACK_HOST = '127.0.0.1';

/** Every table of the public schema except Prisma's own bookkeeping table. */
const TABLES_QUERY = `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;

/**
 * One in-memory PGlite per test file with all migrations applied, served on a random loopback
 * port and used through the same `PrismaService` as production. No Docker, no network.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  // pg_trgm and vector must be loaded: the link_models migration runs `CREATE EXTENSION pg_trgm`,
  // the ai_embeddings migration `CREATE EXTENSION vector` (pgvector 0.8, ADR 0052).
  // The global setup migrates once and dumps the data directory: a spec starts from that copy and
  // falls back to migrating itself when the template is missing, broken or too slow.
  let db = await openFromTemplate();
  if (!db) {
    db = await PGlite.create({ extensions: PGLITE_EXTENSIONS });
    for (const file of migrationFiles()) {
      await db.exec(readFileSync(file, 'utf8'));
    }
  }
  // Not PGLiteSocketServer: it interleaves the messages of parallel connections (see the class).
  const server = new ExchangeSocketServer(db);
  await server.start(LOOPBACK_HOST);
  const url = `postgresql://postgres@${server.getServerConn()}/postgres`;
  const prisma = new PrismaService(url);

  return {
    url,
    prisma,
    async truncateAll() {
      const { rows } = await db.query<{ tablename: string }>(TABLES_QUERY);
      if (rows.length > 0) {
        const names = rows.map((row) => `"${row.tablename}"`).join(', ');
        await db.exec(`TRUNCATE TABLE ${names} CASCADE`);
      }
    },
    async close() {
      await prisma.$disconnect();
      await server.stop();
      await db.close();
    },
  };
}
