#!/usr/bin/env node
// Serves the `e2e` build of the web app (production plus the mock APIs, `nx run web:build:e2e`) as
// static files with the SPA fallback, for the Playwright webServer of apps/web-e2e.
//
//   node tools/e2e/serve-e2e-build.mjs <port>
//
// One plain Node process, started by Playwright itself (no Nx task in between, so another Nx run
// in the workspace can neither wait for it nor stop it):
//  - the build runs first, through Nx (a cache hit when nothing changed), and the server listens
//    only after it succeeded: Playwright's readiness check therefore also waits for the build;
//  - `E2E_PREBUILT=true` (CI: the bundle is downloaded as an artifact) skips the build and fails
//    at once, with the missing folder named, when there is no bundle;
//  - the port is busy, the build fails or the bundle is missing: the message says so and the
//    process exits non-zero, so Playwright reports the real reason instead of a start-up timeout.
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', '..');
const BUNDLE = join(ROOT, 'dist', 'apps', 'web-e2e-build', 'browser');
const PORT = Number(process.argv[2] ?? process.env.E2E_PORT ?? 4210);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function fail(message) {
  console.error(`serve-e2e-build: ${message}`);
  process.exit(1);
}

if (process.env.E2E_PREBUILT !== 'true') {
  console.log(
    'serve-e2e-build: building the e2e bundle (nx run web:build:e2e, cached when current)',
  );
  const build = spawnSync('npx', ['nx', 'run', 'web:build:e2e', '--output-style=static'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, NX_DAEMON: 'false' },
  });
  if (build.status !== 0) {
    fail('the e2e build failed (see its output above); nothing is served');
  }
}
if (!existsSync(join(BUNDLE, 'index.html'))) {
  fail(`no e2e bundle at ${BUNDLE}; run "npx nx run web:build:e2e" first (or unset E2E_PREBUILT)`);
}

/** The file for a request path inside the bundle, or `null` (outside it, or not a file). */
function fileFor(pathname) {
  const target = normalize(join(BUNDLE, decodeURIComponent(pathname)));
  if (target !== BUNDLE && !target.startsWith(BUNDLE + sep)) {
    return null;
  }
  return existsSync(target) && statSync(target).isFile() ? target : null;
}

const server = createServer((request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
  } catch {
    response.writeHead(400).end();
    return;
  }
  const file = (pathname !== '/' && fileFor(pathname)) || null;
  // A path with an extension that is no file is a missing asset (404); any other path is a route.
  if (!file && pathname !== '/' && extname(pathname) !== '') {
    response.writeHead(404).end();
    return;
  }
  const served = file ?? join(BUNDLE, 'index.html');
  const size = statSync(served).size;
  const headers = {
    'content-type': MIME[extname(served)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
    // A video seeks (a chapter button) only when the server answers byte ranges.
    'accept-ranges': 'bytes',
  };
  const range = /^bytes=(\d*)-(\d*)$/u.exec(request.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      return;
    }
    response.writeHead(206, {
      ...headers,
      'content-range': `bytes ${start}-${end}/${size}`,
      'content-length': end - start + 1,
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(served, { start, end }).pipe(response);
    return;
  }
  response.writeHead(200, { ...headers, 'content-length': size });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  createReadStream(served).pipe(response);
});

server.on('error', (error) => {
  fail(
    error.code === 'EADDRINUSE'
      ? `port ${PORT} is already in use (set E2E_PORT to another port)`
      : `the server failed: ${error.message}`,
  );
});
server.listen(PORT, () => console.log(`serve-e2e-build: ${BUNDLE} on http://localhost:${PORT}`));
