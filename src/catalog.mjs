// The catalogue: both legacy game data files, normalised into one list.
// Nothing under g/ or n/ is modified. This module only reads them.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const PUBLIC = path.join(ROOT, 'public');
export const THUMBS = path.join(PUBLIC, 'thumbs');

export function thumbName(relPath, sizeKB) {
  const hash = crypto.createHash('sha1').update(`${relPath}:${sizeKB}`).digest('hex').slice(0, 12);
  return `${hash}.webp`;
}

export function thumbPath(relPath) {
  const file = path.join(ROOT, relPath);
  let sizeKB = 0;
  try {
    sizeKB = Math.round(fs.statSync(file).size / 1024);
  } catch {
    return null;
  }
  const name = thumbName(relPath, sizeKB);
  const out = path.join(THUMBS, name);
  return fs.existsSync(out) ? `/thumbs/${name}` : null;
}

const PUNCT = /[^a-z0-9]+/g;

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(PUNCT, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function loadArray(file, name) {
  const code = fs.readFileSync(file, 'utf8');
  const context = { window: {} };
  vm.createContext(context);
  vm.runInContext(`${code}\n;globalThis.__out = ${name};`, context);
  return Array.isArray(context.__out) ? context.__out : [];
}

function normalizeUrl(value) {
  if (!value) return '';
  const raw = String(value).trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('/')) return raw;
  return `/${raw.replace(/^\.?\//, '')}`;
}

function normalizeImage(value) {
  if (!value) return '';
  const raw = String(value).trim();
  if (/^https?:\/\//i.test(raw)) return ''; // no third-party image requests
  if (raw.startsWith('/')) return raw;
  const rel = raw.replace(/^\.?\//, '');
  return `/${rel}`;
}

const PICKS = [
  '2048', 'slope', 'among us', '1v1.lol', 'retro bowl', 'drift hunters',
  'cookie clicker', 'subway surfers', 'temple run 2', 'happy wheels',
  'moto x3m', 'cluster truck', 'shell shockers', 'crossy road',
  'geometry dash', 'run 3', 'bloxd', 'krunker',
  '8 ball', 'adofai', 'jacksmith', '3d noob destroyer',
];

export function loadCatalog() {
  const curated = loadArray(path.join(ROOT, 'g/load/gamesData.js'), 'games');
  const more = loadArray(path.join(ROOT, 'n/gamesData.js'), 'more');

  const all = [];
  const seenNames = new Set();
  const seenSlugs = new Set();

  const add = (entry, source) => {
    const name = String(entry.name || entry.identifier || '').trim();
    if (!name) return;
    const nameKey = name.toLowerCase().replace(/\s+/g, ' ');
    if (seenNames.has(nameKey)) return;
    const url = normalizeUrl(entry.iframe || entry.iframe2 || '');
    if (!url) return;
    let slug = slugify(entry.identifier || name) || `game-${all.length + 1}`;
    if (seenSlugs.has(slug)) {
      let n = 2;
      while (seenSlugs.has(`${slug}-${n}`)) n += 1;
      slug = `${slug}-${n}`;
    }
    seenNames.add(nameKey);
    seenSlugs.add(slug);

    const image = normalizeImage(entry.img);
    let imageSrc = '';
    let thumb = '';
    if (image && image.startsWith('/g/')) {
      imageSrc = image;
      thumb = thumbPath(image.slice(1)) || '';
    }

    const external = /^https?:\/\//i.test(url);
    const playable = !entry.app && (url.startsWith('/g/') || url.startsWith('/n/'));

    all.push({
      id: slug,
      name,
      slug,
      url,
      image: imageSrc,
      thumb,
      source,
      app: entry.app === true,
      pin: entry.pin === true,
      external,
      playable,
      letter: /^[a-z]/i.test(name) ? name[0].toLowerCase() : '#',
    });
  };

  curated.forEach((entry) => add(entry, 'curated'));
  more.forEach((entry) => add(entry, 'archive'));

  const games = all.filter((game) => !game.app && game.playable);
  const externalApps = all.filter((game) => game.app);

  const staticApps = [
    {
      id: 'app-movies', name: 'movies', description: 'films and series through the proxy.',
      url: 'https://watch.spencerdevs.xyz/', external: true, app: true,
    },
    {
      id: 'app-android', name: 'android', description: 'an android desktop, in a frame.',
      url: 'https://162.ip.nowgg.fun/apps/uncube/7074/now.html', external: true, app: true,
    },
    {
      id: 'app-others', name: 'others', description: 'the nowgg game catalogue.',
      url: 'https://nowgg.fun', external: true, app: true,
    },
  ];

  const staticNames = new Set(staticApps.map((app) => app.name));
  const apps = [...staticApps, ...externalApps
    .filter((app) => !staticNames.has(app.name.toLowerCase()))
    .map((app) => ({
      id: `app-${app.slug}`, name: app.name.toLowerCase(),
      description: 'a third-party app from the catalogue.', url: app.url, external: true, app: true,
    }))];

  const byName = new Map(games.map((game) => [game.name.toLowerCase(), game]));
  const picks = PICKS.map((name) => byName.get(name)).filter((game) => game && game.thumb).slice(0, 6);

  const withArt = games.filter((game) => game.thumb).length;

  const startHere = games.filter((game) => !game.image).slice(-24).reverse();

  return {
    games,
    apps,
    picks,
    startHere,
    stats: {
      total: games.length,
      curated: games.filter((game) => game.source === 'curated').length,
      archive: games.filter((game) => game.source === 'archive').length,
      withArt,
      apps: apps.length,
    },
    byId: new Map(games.map((game) => [game.id, game])),
  };
}

export function relatedTo(catalog, game, count = 6) {
  const sameLetter = catalog.games.filter((item) => item !== game && item.letter === game.letter);
  const others = catalog.games.filter((item) => item !== game && item.letter !== game.letter);
  const index = catalog.games.indexOf(game);
  const pool = [...sameLetter, ...others];
  const picked = [];
  let step = Math.max(1, Math.floor(pool.length / (count + 1)));
  for (let i = index % step; i < pool.length && picked.length < count; i += step) {
    if (!picked.includes(pool[i])) picked.push(pool[i]);
  }
  for (const item of pool) {
    if (picked.length >= count) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked.slice(0, count);
}

export function searchIndex(catalog) {
  // Small rows: [name, id, thumb or "", source flag]. One request, ~30 KB gzipped.
  return catalog.games.map((game) => [game.name, game.id, game.thumb || '', game.source === 'archive' ? 1 : 0]);
}

export function searchGames(catalog, query, limit = 240) {
  const term = String(query || '').trim().toLowerCase();
  if (!term) return catalog.games.slice(0, limit);
  const scored = [];
  for (const game of catalog.games) {
    const name = game.name.toLowerCase();
    let score = -1;
    if (name === term) score = 0;
    else if (name.startsWith(term)) score = 1;
    else if (name.split(/[^a-z0-9]+/).some((word) => word.startsWith(term))) score = 2;
    else if (name.includes(term)) score = 3;
    if (score >= 0) scored.push([score, name.length, game]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return scored.slice(0, limit).map((row) => row[2]);
}
