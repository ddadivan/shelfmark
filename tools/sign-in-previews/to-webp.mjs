// Turns the drawings from generate.py into the WebP files the sign-in cards load
// (480x360, apps/web/public/media/sign-in/<card id>.webp). Usage: node to-webp.mjs <svg dir>
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [source] = process.argv.slice(2);
if (!source) {
  throw new Error('Usage: node tools/sign-in-previews/to-webp.mjs <svg dir>');
}
const target = 'apps/web/public/media/sign-in';
mkdirSync(target, { recursive: true });
for (const file of readdirSync(source).filter((name) => name.endsWith('.svg'))) {
  await sharp(join(source, file), { density: 144 })
    .resize(480, 360)
    .webp({ quality: 78 })
    .toFile(join(target, file.replace(/\.svg$/, '.webp')));
}
