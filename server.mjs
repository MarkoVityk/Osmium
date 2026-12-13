// Osmium server: one process, no dependencies. Renders the pages from the
// catalogue, gzips text once, and serves the legacy game files untouched.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { loadCatalog, searchIndex, ROOT } from './src/catalog.mjs';
import { home, gamesPage, playPage, appsPage, proxyPage, settingsPage, privacyPage, aboutPage, notFound, catalogue, gameCard } from './src/pages.mjs';

const PORT = Number(process.env.OSMIUM_PORT || 9050);
const HOST = '127.0.0.1';
const catalog = loadCatalog();
const searchRows = JSON.stringify(searchIndex(catalog));
const started = Date.now();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.wasm': 'application/wasm', '.data': 'application/octet-stream',
  '.unityweb': 'application/octet-stream', '.swf': 'application/x-shockwave-flash',
};

const PAGE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'fullscreen=(self), gamepad=(self), autoplay=(self)',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'",
};

const htmlCache = new Map();

function render(key, make) {
  if (htmlCache.size > 300) htmlCache.clear();
  let entry = htmlCache.get(key);
  if (!entry) {
    const html = make();
    const gzip = zlib.gzipSync(html, { level: 9 });
    entry = { html, gzip, etag: `"${crypto.createHash('sha1').update(html).digest('base64url')}"` };
    htmlCache.set(key, entry);
  }
  return entry;
}

function sendText(req, res, entry, status = 200, cache = 'no-cache') {
  if (req.headers['if-none-match'] === entry.etag) {
    res.writeHead(304, { ETag: entry.etag, 'Cache-Control': cache }).end();
    return;
  }
  const wantsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = wantsGzip ? entry.gzip : Buffer.from(entry.html);
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Encoding': wantsGzip ? 'gzip' : 'identity',
    'Content-Length': body.length,
    'Cache-Control': cache,
    ETag: entry.etag,
    Vary: 'Accept-Encoding',
    ...PAGE_HEADERS,
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function notFoundPage(res, req) {
  sendText(req, res, render('404', () => notFound(catalog)), 404);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain' });
    res.end('method not allowed');
    return;
  }
  let url;
  try {
    url = new URL(req.url, 'http://osmium.local');
  } catch {
    res.writeHead(400).end('bad request');
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('bad request');
    return;
  }

  if (pathname === '/healthz') {
    const body = JSON.stringify({
      status: 'ok', games: catalog.stats.total, artwork: catalog.stats.withArt,
      uptimeSeconds: Math.round((Date.now() - started) / 1000),
    });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }

  if (pathname === '/search.json') {
    const etag = `"${crypto.createHash('sha1').update(searchRows).digest('base64url')}"`;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag }).end();
      return;
    }
    const gzip = zlib.gzipSync(searchRows, { level: 9 });
    const wantsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const body = wantsGzip ? gzip : Buffer.from(searchRows);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Encoding': wantsGzip ? 'gzip' : 'identity',
      'Content-Length': body.length,
      'Cache-Control': 'public, max-age=300',
      ETag: etag,
      Vary: 'Accept-Encoding',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }

  if (pathname === '/' || pathname === '/index.html') {
    sendText(req, res, render('home', () => home(catalog)));
    return;
  }
  if (pathname === '/games') {
    const q = url.searchParams.get('q') || '';
    const f = ['all', 'art', 'new'].includes(url.searchParams.get('f')) ? url.searchParams.get('f') : 'all';
    const s = ['az', 'za', 'cur'].includes(url.searchParams.get('s')) ? url.searchParams.get('s') : 'az';
    sendText(req, res, render(`games:${q}:${f}:${s}`, () => gamesPage(catalog, { q, filter: f, sort: s })));
    return;
  }
  if (pathname === '/api/games') {
    const q = url.searchParams.get('q') || '';
    const f = ['all', 'art', 'new'].includes(url.searchParams.get('f')) ? url.searchParams.get('f') : 'all';
    const s = ['az', 'za', 'cur'].includes(url.searchParams.get('s')) ? url.searchParams.get('s') : 'az';
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    const limit = Math.min(48, Math.max(1, Number(url.searchParams.get('limit')) || 24));
    const list = catalogue(catalog, { q, filter: f, sort: s });
    const slice = list.slice(offset, offset + limit);
    const body = JSON.stringify({
      html: slice.map((game) => gameCard(game)).join(''),
      next: offset + slice.length,
      total: list.length,
      hasMore: offset + slice.length < list.length,
    });
    const gzip = zlib.gzipSync(body, { level: 6 });
    const wantsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const payload = wantsGzip ? gzip : Buffer.from(body);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Encoding': wantsGzip ? 'gzip' : 'identity',
      'Content-Length': payload.length,
      'Cache-Control': 'no-store',
      Vary: 'Accept-Encoding',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : payload);
    return;
  }
  if (pathname.startsWith('/play/')) {
    const id = pathname.slice(6).replace(/\/+$/, '');
    const game = catalog.byId.get(id);
    if (!game) {
      notFoundPage(res, req);
      return;
    }
    sendText(req, res, render(`play:${id}`, () => playPage(catalog, game)));
    return;
  }
  if (pathname === '/apps') {
    sendText(req, res, render('apps', () => appsPage(catalog)));
    return;
  }
  if (pathname === '/proxy') {
    const target = url.searchParams.get('url') || '';
    sendText(req, res, render(`proxy:${target}`, () => proxyPage(catalog, target)));
    return;
  }
  if (pathname === '/settings') {
    sendText(req, res, render('settings', () => settingsPage(catalog)));
    return;
  }
  if (pathname === '/privacy') {
    sendText(req, res, render('privacy', () => privacyPage(catalog)));
    return;
  }
  if (pathname === '/about') {
    sendText(req, res, render('about', () => aboutPage(catalog)));
    return;
  }
  if (pathname === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=3600' });
    res.end(req.method === 'HEAD' ? undefined : 'User-agent: *\nDisallow: /\n');
    return;
  }

  serveStatic(req, res, pathname);
});

function serveStatic(req, res, pathname) {
  const allowed = pathname.startsWith('/assets/') || pathname.startsWith('/thumbs/') ||
    pathname.startsWith('/g/') || pathname.startsWith('/n/') || pathname.startsWith('/reactive/') ||
    pathname === '/favicon.ico';
  if (!allowed || pathname.includes('..')) {
    notFoundPage(res, req);
    return;
  }
  const file = pathname.startsWith('/thumbs/')
    ? path.join(ROOT, 'public', pathname)
    : pathname.startsWith('/assets/')
      ? path.join(ROOT, 'src', pathname)
      : path.join(ROOT, pathname);
  if (!file.startsWith(ROOT)) {
    notFoundPage(res, req);
    return;
  }
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    notFoundPage(res, req);
    return;
  }
  if (!stat.isFile()) {
    notFoundPage(res, req);
    return;
  }

  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const compressible = /^(text\/|application\/(json|xml|javascript))/.test(type);
  const isPageFile = ['.html', '.htm', '.js', '.mjs', '.css', '.json', '.xml', '.txt'].includes(ext);
  const cache = isPageFile ? 'public, max-age=300' : 'public, max-age=31536000, immutable';
  const etag = `"${stat.size.toString(16)}-${Math.round(stat.mtimeMs).toString(16)}"`;

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cache }).end();
    return;
  }

  const headers = {
    'Content-Type': type,
    'Cache-Control': cache,
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  };
  if (!pathname.startsWith('/assets/')) headers['X-Frame-Options'] = 'SAMEORIGIN';

  if (compressible && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && stat.size > 512) {
    fs.readFile(file, (error, buffer) => {
      if (error) { notFoundPage(res, req); return; }
      const body = zlib.gzipSync(buffer, { level: 6 });
      res.writeHead(200, {
        ...headers,
        'Content-Encoding': 'gzip',
        'Content-Length': body.length,
        Vary: 'Accept-Encoding',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    });
    return;
  }

  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(file).pipe(res);
}

server.listen(PORT, HOST, () => {
  console.log(`osmium on http://${HOST}:${PORT} — ${catalog.stats.total} games, ${catalog.stats.withArt} with artwork`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
