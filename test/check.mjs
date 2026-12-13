// HTTP integration checks for the Osmium server.
//   node test/check.mjs
// Runs against a live server; BASE_URL overrides http://127.0.0.1:9050.
import http from 'node:http';
import zlib from 'node:zlib';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:9050';
let passed = 0;
let failed = 0;
const failures = [];

function ok(condition, name, detail = '') {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function eq(actual, expected, name) {
  ok(actual === expected, name, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function request(pathname, { headers = {}, method = 'GET' } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, BASE);
    const req = http.request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        let body = Buffer.concat(chunks);
        const rawLength = body.length;
        if (res.headers['content-encoding'] === 'gzip') {
          try { body = zlib.gunzipSync(body); } catch { /* leave raw */ }
        }
        resolve({ status: res.statusCode, headers: res.headers, body, rawLength, text: body.toString('utf8') });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

const pages = [
  ['/', 'home'], ['/games', 'games'], ['/games?q=2048', 'games search'],
  ['/games?f=art', 'games artwork'], ['/games?f=new', 'games new'],
  ['/games?s=za', 'games sort'], ['/games?page=2', 'games page 2'],
  ['/apps', 'apps'], ['/proxy', 'proxy'], ['/settings', 'settings'],
  ['/privacy', 'privacy'], ['/about', 'about'], ['/play/2048', 'game page'],
];

const results = {};
for (const [path, name] of pages) {
  const res = await request(path);
  results[path] = res;
  eq(res.status, 200, `${name} returns 200`);
  ok(res.text.startsWith('<!doctype html>'), `${name} is a document`);
  ok(res.text.includes('<html lang="en">'), `${name} sets the language`);
  ok(res.text.includes('name="viewport"'), `${name} has a viewport`);
  ok(res.text.includes('class="rail"') && res.text.includes('class="stage"'), `${name} has the shell`);
  ok(res.text.includes('class="skip"'), `${name} has a skip link`);
  ok(!/<script[^>]+src="https?:/i.test(res.text), `${name} loads no third-party script`);
  ok(!/googletagmanager|adsbygoogle|particles\.js|lucide|gtag\(/i.test(res.text), `${name} has no analytics, ads or particles`);
  ok(!/<link[^>]+href="https?:/i.test(res.text), `${name} loads no third-party stylesheet`);
  const images = [...res.text.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  ok(images.every((src) => src.startsWith('/') || src.startsWith('data:')), `${name} loads only local images`);
  ok(res.text.includes('assets/figtree.woff2'), `${name} preloads the local font`);
  ok(res.text.includes('<style>'), `${name} inlines the critical css`);
  ok(!res.text.includes('<link rel="stylesheet"'), `${name} has no render-blocking stylesheet`);
}

// ----- home
{
  const home = results['/'];
  ok(home.text.includes('start here'), 'home shows the picks');
  ok(home.text.includes('search games'), 'home has a search field');
  ok(home.text.includes('ctrl') && home.text.includes('kbd'), 'home mentions the shortcut');
  ok(home.text.includes('jump back in'), 'home reserves the recent list');
}

// ----- games list and search
{
  const games = results['/games'];
  ok(games.text.includes('2,549 results') || games.text.includes('2,549 result'), 'games shows the total');
  ok(games.text.includes('page 1 of'), 'games shows pagination');
  const search = results['/games?q=2048'];
  ok(search.text.includes('result') && search.text.includes('2048'), 'search finds 2048');
  ok(search.text.includes('results for'), 'search states the query');
  ok(!search.text.includes('no games match'), 'working search is not empty');
  ok(search.text.includes('href="/play/2048"'), 'search links to the game');
  ok(results['/games?page=2'].text.includes('page 2 of'), 'page 2 is marked');
  ok(results['/games?f=art'].text.includes('with artwork'), 'artwork filter is active');
  ok(results['/games?f=new'].text.includes('>new<') || results['/games?f=new'].text.includes('new'), 'new filter is active');
  const many = results['/games'];
  ok((many.text.match(/class="card"/g) || []).length === 60, 'games renders 60 cards per page');
}

// ----- empty state
{
  const empty = await request('/games?q=zzzznotagamezzzz');
  eq(empty.status, 200, 'empty search returns 200');
  ok(empty.text.includes('no games match'), 'empty search has an empty state');
  ok(empty.text.includes('clear search'), 'empty state offers a way out');
  ok(!empty.text.includes('class="card"'), 'empty search renders no cards');
}

// ----- game page
{
  const play = results['/play/2048'];
  ok(/<iframe[^>]+id="game-frame"/.test(play.text), 'game page has the frame');
  ok(play.text.includes('src="/g/load/2048/index.html"'), 'game frame points at the build');
  ok(play.text.includes('id="favourite"'), 'game page has a favourite control');
  ok(play.text.includes('data-name="2048"'), 'favourite carries the game name');
  ok(play.text.includes('player-error') && play.text.includes('did not load'), 'game page has an error state');
  ok(play.text.includes('loading game'), 'game page has a loading state');
  const related = (play.text.match(/<a class="row" href="\/play\//g) || []).length;
  eq(related, 6, 'game page shows six related games');
  ok(play.text.includes('<dl class="detail-grid">'), 'game page shows details');
}

// ----- unknown paths
{
  const slug = await request('/play/does-not-exist');
  eq(slug.status, 404, 'unknown game returns 404');
  ok(slug.text.includes('that page is not here'), 'unknown game shows the 404 page');
  const path = await request('/no/such/page');
  eq(path.status, 404, 'unknown path returns 404');
  const missing = await request('/thumbs/not-a-file.webp');
  eq(missing.status, 404, 'unknown asset returns 404');
}

// ----- health and search index
{
  const health = await request('/healthz');
  eq(health.status, 200, 'healthz returns 200');
  const json = JSON.parse(health.text);
  eq(json.status, 'ok', 'healthz reports ok');
  ok(json.games > 2000, 'healthz reports the game count');
  eq(health.headers['cache-control'], 'no-store', 'healthz is not cached');

  const index = await request('/search.json', { headers: { 'accept-encoding': 'gzip' } });
  eq(index.status, 200, 'search index returns 200');
  eq(index.headers['content-encoding'], 'gzip', 'search index is gzipped');
  ok(index.headers['content-type'].startsWith('application/json'), 'search index is json');
  const rows = JSON.parse(index.text);
  ok(Array.isArray(rows) && rows.length > 2000, 'search index has every game');
  ok(rows.every((row) => Array.isArray(row) && row.length === 4), 'search rows have four fields');
  ok(rows.every((row) => typeof row[0] === 'string' && typeof row[1] === 'string'), 'search rows have name and id');
}

// ----- compression, etag, cache
{
  const gz = await request('/', { headers: { 'accept-encoding': 'gzip' } });
  eq(gz.headers['content-encoding'], 'gzip', 'html is gzipped');
  eq(gz.headers.vary, 'Accept-Encoding', 'html varies on encoding');
  const raw = await request('/', { headers: { 'accept-encoding': 'identity' } });
  ok(gz.rawLength < raw.rawLength, 'gzip is smaller than identity', `${gz.rawLength} vs ${raw.rawLength}`);

  const first = await request('/games');
  const etag = first.headers.etag;
  ok(Boolean(etag), 'pages carry an etag');
  const repeat = await request('/games', { headers: { 'if-none-match': etag } });
  eq(repeat.status, 304, 'a matching etag gets 304');

  const js = await request('/assets/app.js');
  eq(js.status, 200, 'app.js is served');
  ok(/max-age=\d+/.test(js.headers['cache-control'] || ''), 'app.js has a cache lifetime');
  eq(js.headers['x-content-type-options'], 'nosniff', 'app.js is nosniff');

  const thumb = await request('/thumbs/f1d9af2e1c58.webp');
  eq(thumb.status, 200, 'a thumbnail is served');
  ok((thumb.headers['cache-control'] || '').includes('immutable'), 'thumbnails are immutable');
  eq(thumb.headers['content-type'], 'image/webp', 'thumbnails are webp');

  const font = await request('/assets/figtree.woff2');
  eq(font.status, 200, 'the local font is served');
  const mark = await request('/assets/mark.svg');
  eq(mark.status, 200, 'the mark is served');
}

// ----- settings and shell details
{
  const settings = results['/settings'];
  ok(settings.text.includes('data-setting="theme"'), 'settings has a theme control');
  ok(settings.text.includes('data-setting="text"'), 'settings has a text size control');
  ok(settings.text.includes('data-setting="density"'), 'settings has a density control');
  ok(settings.text.includes('data-setting="history"'), 'settings has a recent-games control');
  ok(settings.text.includes('id="clear-data"'), 'settings can clear local data');
  ok(settings.text.includes('ctrl') && settings.text.includes('keyboard'), 'settings lists shortcuts');

  const home = results['/'];
  ok(home.text.includes('id="palette"'), 'every page carries the quick search dialog');
  ok(home.text.includes('id="palette-input"'), 'quick search has an input');
  ok(home.text.includes('id="theme-toggle"'), 'every page has a theme toggle');
  ok(home.text.includes('id="toast"'), 'every page has a status toast');

  const proxy = results['/proxy'];
  ok(proxy.text.includes('action="/proxy"'), 'proxy has a real form');
  ok(proxy.text.includes('no address yet'), 'proxy has an empty state');
  const proxied = await request('/proxy?url=https%3A%2F%2Fexample.com%2F');
  eq(proxied.status, 200, 'proxy with an address returns 200');
  ok(proxied.text.includes('/reactive/embed.html#'), 'proxy embeds the existing proxy');
  ok(proxied.text.includes('open directly'), 'proxy offers a direct link');
}

// ----- method handling
{
  const post = await request('/', { method: 'POST', headers: { 'content-length': '0' } });
  eq(post.status, 405, 'POST is refused');
  eq(post.headers.allow, 'GET, HEAD', '405 names the allowed methods');
  const head = await request('/', { method: 'HEAD' });
  eq(head.status, 200, 'HEAD works');
  eq(head.body.length, 0, 'HEAD sends no body');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.log('\nfailures:');
  failures.forEach((line) => console.log(`  - ${line}`));
  process.exit(1);
}
console.log('all http checks passed');
