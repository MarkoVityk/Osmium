// Build: make 320 px webp thumbnails for local game artwork.
//   node scripts/build.mjs
// Every game with artwork gets one file in public/thumbs. The catalogue derives
// the same name from the source path and size, so no manifest is needed.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadCatalog, thumbName, THUMBS, ROOT } from '../src/catalog.mjs';

fs.mkdirSync(THUMBS, { recursive: true });
const catalog = loadCatalog();
const sources = [...new Set(catalog.games.map((game) => game.image).filter(Boolean))];

let made = 0;
let skipped = 0;
let failed = 0;

for (const url of sources) {
  const rel = url.slice(1);
  const file = path.join(ROOT, rel);
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    failed += 1;
    continue;
  }
  const sizeKB = Math.round(stat.size / 1024);
  const out = path.join(THUMBS, thumbName(rel, sizeKB));
  if (fs.existsSync(out)) { skipped += 1; continue; }
  const result = spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', file,
    '-vf', "scale='min(320,iw)':-1", '-c:v', 'libwebp', '-quality', '72', out,
  ], { stdio: 'ignore' });
  if (result.status === 0) made += 1;
  else { failed += 1; if (fs.existsSync(out)) fs.rmSync(out); }
}

const bytes = fs.readdirSync(THUMBS).reduce((sum, name) => sum + fs.statSync(path.join(THUMBS, name)).size, 0);
console.log(`thumbnails: ${made} made, ${skipped} kept, ${failed} failed, ${(bytes / 1024 / 1024).toFixed(2)} MB total`);
