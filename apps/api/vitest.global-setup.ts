import { existsSync } from 'node:fs';
import {
  buildTemplate,
  PGLITE_TEMPLATE_ENV,
  PGLITE_TEMPLATE_GUARD_MS,
  templateKey,
  templatePath,
} from './test-utils/pglite-template';

/**
 * Migrates one PGlite once per run (or reuses the cached dump of the same migrations) so each
 * database spec starts from a data directory instead of replaying every migration. Any failure
 * leaves the variable unset and the specs fall back to migrating themselves.
 */
export default async function setup(): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const path = templatePath(templateKey());
    if (!existsSync(path)) {
      const guard = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('template build timed out')),
          PGLITE_TEMPLATE_GUARD_MS,
        );
      });
      await Promise.race([buildTemplate(path), guard]);
    }
    process.env[PGLITE_TEMPLATE_ENV] = path;
  } catch (error) {
    console.warn(`PGlite template not used: ${error instanceof Error ? error.message : 'failed'}`);
  } finally {
    clearTimeout(timer);
  }
}
