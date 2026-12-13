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
const cards = (html) => (html.match(/class="game-card"/g) || []).length;

const pages = [
  ['/', 'home'],
  ['/games', 'games'],
  ['/games?q=2048', 'games search'],
  ['/games?f=art', 'games artwork'],
  ['/games?f=new', 'games new'],
  ['/games?s=za', 'games sort'],
  ['/games?s=cur', 'games chosen'],
  ['/apps', 'apps'],
  ['/proxy', 'proxy'],
  ['/proxy?url=https%3A%2F%2Fexample.com%2F', 'proxy frame'],
  ['/settings', 'settings'],
  ['/privacy', 'privacy'],
  ['/about', 'about'],
  ['/play/2048', 'game page'],
];

const results = {};
for (const [path, name] of pages) {
  const res = await request(path);
  results[path] = res;
  eq(res.status, 200, `${name} returns 200`);
  ok(res.text.startsWith('<!doctype html>'), `${name} is a document`);
  ok(res.text.includes('<html lang="en">'), `${name} sets the language`);
  ok(res.text.includes('name="viewport"'), `${name} has a viewport`);
  ok(res.text.includes('class="dock"'), `${name} has the bottom dock`);
  eq((res.text.match(/class="dock-link"/g) || []).length, 5, `${name} dock has five links`);
  if (['/', '/games', '/apps', '/proxy', '/settings'].includes(path)) {
    ok(res.text.includes('aria-current="page"'), `${name} marks the active dock item`);
  }
  ok(res.text.includes('class="skip"'), `${name} has a skip link`);
  ok(!res.text.includes('class="rail"') && !res.text.includes('class="topbar"'), `${name} has no side rail or top bar`);
  ok(!res.text.includes('class="monogram"'), `${name} has no monogram`);
  ok(!/<script[^>]+src="https?:/i.test(res.text), `${name} loads no third-party script`);
  ok(!/googletagmanager|adsbygoogle|particles\.js|lucide|gtag\(/i.test(res.text), `${name} has no analytics, ads or particles`);
  ok(!/<link[^>]+href="https?:/i.test(res.text), `${name} loads no third-party stylesheet`);
  const images = [...res.text.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  ok(images.every((src) => src.startsWith('/') || src.startsWith('data:')), `${name} loads only local images`);
  ok(res.text.includes('src/assets/figtree.woff2') || res.text.includes('/assets/figtree.woff2'), `${name} preloads the local font`);
  ok(res.text.includes('<style>'), `${name} inlines the critical css`);
  ok(!res.text.includes('<link rel="stylesheet"'), `${name} has no render-blocking stylesheet`);
  ok(!res.text.includes('page='), `${name} has no page parameter`);
}

// ----- home
{
  const home = results['/'];
  ok(home.text.includes('2,549 games.'), 'home states the count');
  ok(home.text.includes('id="home-search"'), 'home has a search field');
  ok(home.text.includes('class="btn btn-primary"'), 'home search has the primary button');
  ok(home.text.includes('chosen'), 'home shows the chosen games');
  ok(home.text.includes('new additions'), 'home shows new additions');
  ok(home.text.includes('id="recent-section"') && home.text.includes('hidden'), 'recent list starts hidden, not as an empty panel');
  ok(home.text.includes('id="clear-recent"'), 'recent list has a clear control');
  ok(!home.text.includes('class="stat"'), 'home has no row of three stat cards');
  ok(!home.text.includes('class="hero"'), 'home has no wide hero band');
  eq(cards(home.text), 6, 'home renders six picks as cards');
  ok(!home.text.includes('class="game-blank"'), 'every pick has artwork');
  const h1s = (home.text.match(/<h1/g) || []).length;
  eq(h1s, 1, 'home has one h1');
}

// ----- games list and feed
{
  const games = results['/games'];
  ok(games.text.includes('id="catalogue-count">2,549'), 'games states the total');
  eq(cards(games.text), 36, 'games renders 36 initial cards, six rows');
  ok(games.text.includes('id="catalogue"'), 'games has the catalogue container');
  ok(games.text.includes('data-rows="6"'), 'feed has the batch row config');
  ok(games.text.includes('data-reserve="1"'), 'feed has the reserve config');
  ok(games.text.includes('data-offset="36"'), 'feed starts at the initial offset');
  ok(games.text.includes('data-total="2549"'), 'feed carries the total');
  ok(games.text.includes('id="feed-sentinel"'), 'feed has a sentinel');
  ok(games.text.includes('id="feed-end"'), 'feed has an end line');
  ok(games.text.includes('id="feed-error"'), 'feed has an error line');
  ok(games.text.includes('id="feed-retry"'), 'feed has a retry control');
  ok(!games.text.includes('page 1 of'), 'games has no pagination marker');
  ok(!games.text.includes('previous') && !games.text.includes('next page'), 'games has no pager buttons');
  ok(games.text.includes('aria-current="true"'), 'games marks the active filter');

  const page2 = await request('/games?page=2');
  eq(page2.status, 200, 'a page parameter is ignored and still returns 200');
  eq(cards(page2.text), 36, 'a page parameter does not change the batch');
  eq((page2.text.match(/data-id="([^"]+)"/) || [])[1], (games.text.match(/data-id="([^"]+)"/) || [])[1], 'page parameter does not move the first card');

  const search = results['/games?q=2048'];
  ok(search.text.includes('matching “2048”'), 'search states the query');
  ok(search.text.includes('href="/play/2048"'), 'search links to the game');
  ok(cards(search.text) > 0 && cards(search.text) < 24, 'search narrows the initial batch');
  ok(search.text.includes('id="catalogue-search"'), 'search keeps the field');
  ok(results['/games?f=art'].text.includes('id="catalogue-count">236'), 'artwork filter counts 236');
  ok(results['/games?f=new'].text.includes('id="catalogue-count">2,312'), 'new filter counts 2,312');
  ok(results['/games?s=za'].text.includes('data-id="clnightfire"') || results['/games?s=za'].text.includes('data-id='), 'sort returns games');
  ok(results['/games?s=cur'].text.includes('data-id="2048"'), 'chosen-first sort puts a chosen game first');
}

// ----- empty state
{
  const empty = await request('/games?q=zzzznotagamezzzz');
  eq(empty.status, 200, 'empty search returns 200');
  ok(empty.text.includes('no games match that'), 'empty search has an empty state');
  ok(empty.text.includes('clear search'), 'empty state offers a way out');
  eq(cards(empty.text), 0, 'empty search renders no cards');
  ok(empty.text.includes('data-total="0"'), 'empty feed reports zero');
}

// ----- catalogue api
{
  const first = await request('/api/games?limit=10');
  eq(first.status, 200, 'api returns 200');
  ok(first.headers['content-type'].startsWith('application/json'), 'api is json');
  okayJson(first);
  const firstJson = JSON.parse(first.text);
  eq(cards(firstJson.html), 10, 'api honors the limit');
  eq(firstJson.next, 10, 'api reports the next offset');
  eq(firstJson.total, 2549, 'api reports the total');
  eq(firstJson.hasMore, true, 'api says there is more');

  const second = await request('/api/games?offset=10&limit=10');
  const secondJson = JSON.parse(second.text);
  eq(secondJson.next, 20, 'second batch advances the offset');
  const firstIds = (firstJson.html.match(/data-id="([^"]+)"/g) || []);
  const secondIds = (secondJson.html.match(/data-id="([^"]+)"/g) || []);
  ok(firstIds.every((id) => !secondIds.includes(id)), 'batches do not repeat games');

  const end = await request('/api/games?offset=2540&limit=20');
  const endJson = JSON.parse(end.text);
  eq(endJson.hasMore, false, 'the end of the catalogue says no more');
  eq(endJson.next, 2549, 'the end offset equals the total');
  eq(cards(endJson.html), 9, 'the last batch holds the remainder');

  const searchApi = await request('/api/games?q=2048&limit=10');
  const searchJson = JSON.parse(searchApi.text);
  ok(searchJson.total >= 1 && searchJson.total < 100, 'api search narrows the total');
  ok(searchJson.html.includes('/play/2048'), 'api search returns 2048');

  const artApi = await request('/api/games?f=art&limit=5');
  eq(JSON.parse(artApi.text).total, 236, 'api artwork filter has 236');
  const newApi = await request('/api/games?f=new&limit=5');
  eq(JSON.parse(newApi.text).total, 2312, 'api new filter has 2,312');

  const clamp = await request('/api/games?limit=999');
  const clampJson = JSON.parse(clamp.text);
  ok(cards(clampJson.html) <= 48, 'api clamps a huge limit', `got ${cards(clampJson.html)}`);

  const negative = await request('/api/games?offset=-5&limit=5');
  const negativeJson = JSON.parse(negative.text);
  eq(negativeJson.next, 5, 'api clamps a negative offset to zero');

  const none = await request('/api/games?q=zzzznotagamezzzz');
  const noneJson = JSON.parse(none.text);
  eq(noneJson.total, 0, 'api empty search has total zero');
  eq(noneJson.html, '', 'api empty search has no cards');
  eq(noneJson.hasMore, false, 'api empty search has no more');

  eq((await request('/api/games', { method: 'POST', headers: { 'content-length': '0' } })).status, 405, 'api refuses POST');

  function okayJson(response) {
    ok(response.text.trim().startsWith('{'), 'api body is an object');
    ok(!response.headers['cache-control'] || response.headers['cache-control'] === 'no-store', 'api is not cached');
  }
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
  ok(play.text.includes('id="player-reload"'), 'game page can reload');
  ok(play.text.includes('id="player-restart"'), 'game page can start over');
  ok(play.text.includes('id="player-fullscreen"'), 'game page can go fullscreen');
  const related = (play.text.match(/<a class="row" href="\/play\//g) || []).length;
  eq(related, 6, 'game page shows six related games');
  ok(play.text.includes('<dl class="details">'), 'game page shows details');
}

// ----- unknown paths
{
  const slug = await request('/play/does-not-exist');
  eq(slug.status, 404, 'unknown game returns 404');
  ok(slug.text.includes('not here.'), 'unknown game shows the 404 page');
  const path = await request('/no/such/page');
  eq(path.status, 404, 'unknown path returns 404');
  eq((await request('/thumbs/not-a-file.webp')).status, 404, 'unknown asset returns 404');
  eq((await request('/g/%zz')).status, 400, 'a malformed path returns 400');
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
  eq((await request('/games', { headers: { 'if-none-match': etag } })).status, 304, 'a matching etag gets 304');

  const js = await request('/assets/app.js');
  eq(js.status, 200, 'app.js is served');
  ok(/max-age=\d+/.test(js.headers['cache-control'] || ''), 'app.js has a cache lifetime');
  eq(js.headers['x-content-type-options'], 'nosniff', 'app.js is nosniff');

  const thumb = await request('/thumbs/f1d9af2e1c58.webp');
  eq(thumb.status, 200, 'a thumbnail is served');
  ok((thumb.headers['cache-control'] || '').includes('immutable'), 'thumbnails are immutable');
  eq(thumb.headers['content-type'], 'image/webp', 'thumbnails are webp');
  eq((await request('/assets/figtree.woff2')).status, 200, 'the local font is served');
  eq((await request('/assets/mark.svg')).status, 200, 'the mark is served');
}

// ----- settings
{
  const settings = results['/settings'];
  eq((settings.text.match(/class="group"/g) || []).length, 3, 'settings has three groups');
  ok(!settings.text.includes('class="panel"'), 'settings has no card panels');
  for (const name of ['theme', 'text', 'density', 'motion', 'external', 'history']) {
    ok(settings.text.includes(`data-setting="${name}"`), `settings has the ${name} control`);
  }
  ok(settings.text.includes('id="clear-data"'), 'settings can clear local data');
  ok(settings.text.includes('id="data-count"'), 'settings shows the saved count');
  ok(settings.text.includes('quick search') && settings.text.includes('ctrl k'), 'settings lists shortcuts');
}

// ----- proxy
{
  const proxy = results['/proxy'];
  ok(proxy.text.includes('action="/proxy"'), 'proxy has a real form');
  ok(!proxy.text.includes('id="proxy-frame"'), 'proxy has no frame before an address');
  ok((proxy.text.match(/class="link" href="\/proxy\?url=/g) || []).length === 8, 'proxy has eight shortcuts');
  const proxied = results['/proxy?url=https%3A%2F%2Fexample.com%2F'];
  ok(proxied.text.includes('/reactive/embed.html#'), 'proxy embeds the existing proxy');
  ok(proxied.text.includes('open on its own'), 'proxy offers a direct link');
  const rejected = await request('/proxy?url=javascript%3Aalert(1)');
  eq(rejected.status, 200, 'a bad proxy address still answers');
  ok(!rejected.text.includes('javascript:alert(1)"'), 'a bad proxy address is not reflected into a link');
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
