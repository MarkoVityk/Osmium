// Catalogue unit checks. No server needed.
//   node test/catalog.mjs
import fs from 'node:fs';
import path from 'node:path';
import { loadCatalog, searchGames, relatedTo, searchIndex, slugify, ROOT } from '../src/catalog.mjs';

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

const catalog = loadCatalog();

// ----- size and identity
ok(catalog.games.length > 2000, 'catalogue has more than 2000 games', `got ${catalog.games.length}`);
eq(catalog.stats.total, catalog.games.length, 'stats total matches the list');
eq(catalog.stats.curated + catalog.stats.archive, catalog.stats.total, 'curated and archive add up');
ok(catalog.stats.withArt > 0, 'some games have artwork');
ok(catalog.stats.apps >= 3, 'there are apps');
eq(new Set(catalog.games.map((game) => game.id)).size, catalog.games.length, 'every id is unique');
eq(new Set(catalog.games.map((game) => game.slug)).size, catalog.games.length, 'every slug is unique');
eq(catalog.byId.size, catalog.games.length, 'the id map has every game');

// ----- shape (one check per rule, with the first offenders named)
const sample = (list) => list.slice(0, 3).map((game) => game.id).join(', ');
{
  const badNames = catalog.games.filter((game) => !game.name || game.name.trim() !== game.name);
  ok(badNames.length === 0, 'every name is clean', sample(badNames));
  const badUrls = catalog.games.filter((game) => !game.url.startsWith('/g/') && !game.url.startsWith('/n/'));
  ok(badUrls.length === 0, 'every url is local', sample(badUrls));
  const badImages = catalog.games.filter((game) => game.image && !game.image.startsWith('/g/'));
  ok(badImages.length === 0, 'every image is local', sample(badImages));
  const scripts = catalog.games.filter((game) => /^javascript:/i.test(game.url) || /^javascript:/i.test(game.image));
  ok(scripts.length === 0, 'no javascript urls', sample(scripts));
  const badIds = catalog.games.filter((game) => game.id !== slugify(game.id));
  ok(badIds.length === 0, 'every id is url safe', sample(badIds));
  const badPairs = catalog.games.filter((game) => Boolean(game.thumb) !== Boolean(game.image));
  ok(badPairs.length === 0, 'a thumb only comes with artwork', sample(badPairs));
  const badPaths = catalog.games.filter((game) => game.thumb && (!game.thumb.startsWith('/thumbs/') || !game.thumb.endsWith('.webp')));
  ok(badPaths.length === 0, 'every thumb path is a webp under /thumbs', sample(badPaths));
  const missing = catalog.games.filter((game) => game.thumb && !fs.existsSync(path.join(ROOT, 'public', game.thumb)));
  ok(missing.length === 0, 'every advertised thumb exists', sample(missing));
  eq(catalog.games.filter((game) => game.thumb).length, catalog.stats.withArt, 'artwork count matches the thumbs');
}

// ----- no duplicate names
const names = catalog.games.map((game) => game.name.toLowerCase());
eq(new Set(names).size, names.length, 'every visible name is unique');

// ----- search ranking
{
  const exact = searchGames(catalog, '2048', 10);
  eq(exact[0]?.name, '2048', 'exact name comes first');
  const prefix = searchGames(catalog, 'slop', 10);
  ok(prefix.length > 0 && prefix[0].name.toLowerCase().startsWith('slop'), 'prefix beats substring');
  const substring = searchGames(catalog, 'craft', 10);
  ok(substring.length > 0, 'substring search finds something');
  const nonsense = searchGames(catalog, 'zzzznotagamezzzz', 10);
  eq(nonsense.length, 0, 'nonsense has no results');
  eq(searchGames(catalog, '', 5).length, 5, 'empty search is capped');
  const broad = searchGames(catalog, 'a', 5000);
  ok(broad.length > 0, 'single letter search works');
}

// ----- related
{
  const game = catalog.games[0];
  const related = relatedTo(catalog, game, 6);
  eq(related.length, 6, 'six related games');
  ok(!related.some((item) => item.id === game.id), 'related excludes the game itself');
  eq(new Set(related.map((item) => item.id)).size, 6, 'related has no duplicates');
}

// ----- index
{
  const rows = searchIndex(catalog);
  eq(rows.length, catalog.games.length, 'search index covers the catalogue');
  ok(rows.every((row) => typeof row[0] === 'string' && typeof row[1] === 'string'), 'index rows are strings');
  ok(rows.every((row) => row[2] === '' || row[2].startsWith('/thumbs/')), 'index thumbs are local');
  ok(rows.every((row) => row[3] === 0 || row[3] === 1), 'index marks the archive');
  ok(JSON.stringify(rows).length < 400000, 'search index stays small');
}

// ----- picks and app links
{
  ok(catalog.picks.length > 0, 'there are picks');
  ok(catalog.picks.every((game) => catalog.byId.has(game.id)), 'picks are real games');
  ok(catalog.apps.every((app) => typeof app.url === 'string' && app.url.length > 4), 'apps have addresses');
  ok(catalog.apps.every((app) => app.name === app.name.toLowerCase()), 'app names are lowercase');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.log('\nfailures:');
  failures.slice(0, 30).forEach((line) => console.log(`  - ${line}`));
  process.exit(1);
}
console.log('all catalogue checks passed');
