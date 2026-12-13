// Control audit: every rendered control must be a real link, a submitted form
// field, or a button whose id the client script handles.
//   node test/controls.mjs
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:9050';
const ROOT = path.resolve(import.meta.dirname, '..');
const APP = fs.readFileSync(path.join(ROOT, 'src/assets/app.js'), 'utf8');
const PAGES = ['/', '/games', '/games?q=2048', '/play/2048', '/apps', '/proxy', '/proxy?url=https%3A%2F%2Fexample.com%2F', '/settings', '/privacy', '/about', '/nope'];

let passed = 0;
let failed = 0;
const failures = [];
const table = [];

function ok(condition, name, detail = '') {
  if (condition) passed += 1;
  else {
    failed += 1;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function get(pathname) {
  return new Promise((resolve, reject) => {
    http.get(new URL(pathname, BASE), (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, text: body }));
    }).on('error', reject);
  });
}

function attr(tag, name) {
  const match = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag);
  return match ? match[1] : null;
}

function insideForm(html, index) {
  const before = html.slice(0, index);
  const open = before.lastIndexOf('<form');
  const close = before.lastIndexOf('</form>');
  return open !== -1 && open > close;
}

for (const page of PAGES) {
  const { status, text } = await get(page);
  const controls = [];
  let pagePassed = 0;
  let pageFailed = 0;

  function check(condition, label, detail) {
    if (condition) { passed += 1; pagePassed += 1; }
    else { failed += 1; pageFailed += 1; failures.push(`${page} ${label}${detail ? ` — ${detail}` : ''}`); }
  }

  for (const match of text.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)) {
    const tag = match[0].slice(0, match[0].indexOf('>'));
    const id = attr(tag, 'id');
    const type = (attr(tag, 'type') || 'submit').toLowerCase();
    const dataValue = attr(tag, 'data-value');
    const label = (id || dataValue || match[1].replace(/<[^>]+>/g, '').trim() || 'button').slice(0, 32);
    controls.push({ kind: 'button', label });
    if (id && APP.includes(id)) { check(true, `button ${label}`); continue; }
    if (dataValue && text.includes('data-setting=')) { check(true, `button ${label}`); continue; }
    if (type === 'submit' && insideForm(text, match.index)) { check(true, `button ${label}`); continue; }
    check(false, `button ${label}`, 'no handler and not in a form');
  }

  for (const match of text.matchAll(/<a\b[^>]*>/gi)) {
    const tag = match[0];
    const href = attr(tag, 'href');
    const label = href || '(no href)';
    controls.push({ kind: 'link', label });
    if (!href) { check(false, `link ${label}`, 'no href'); continue; }
    if (href === '#' || /^javascript:/i.test(href)) { check(false, `link ${label}`, 'dead href'); continue; }
    if (href.startsWith('#') && !text.includes(`id="${href.slice(1)}"`)) { check(false, `link ${label}`, 'anchor has no target'); continue; }
    check(true, `link ${label}`);
  }

  for (const match of text.matchAll(/<input\b[^>]*>/gi)) {
    const tag = match[0];
    const id = attr(tag, 'id');
    const name = attr(tag, 'name');
    const label = id || name || (attr(tag, 'type') || 'input');
    controls.push({ kind: 'input', label });
    if (id && APP.includes(id)) { check(true, `input ${label}`); continue; }
    if (name && insideForm(text, match.index)) { check(true, `input ${label}`); continue; }
    check(false, `input ${label}`, 'no name, id handler or form');
  }

  for (const match of text.matchAll(/<select\b[^>]*>/gi)) {
    const tag = match[0];
    const id = attr(tag, 'id');
    const name = attr(tag, 'name');
    const label = id || name || 'select';
    controls.push({ kind: 'select', label });
    check(Boolean((id || name) && insideForm(text, match.index)), `select ${label}`);
  }

  for (const match of text.matchAll(/<form\b[^>]*>/gi)) {
    const tag = match[0];
    const action = attr(tag, 'action');
    const method = (attr(tag, 'method') || 'get').toLowerCase();
    const label = action || 'form';
    controls.push({ kind: 'form', label });
    check(Boolean(action) && ['get', 'post'].includes(method), `form ${label}`);
  }

  check(!/\son(click|change|submit|input|keydown)\s*=/i.test(text), 'no inline handlers');
  table.push({ page: `${page} (${status})`, controls: controls.length, failed: pageFailed });
}

// The dialog controls live on every page; check the handler ids exist once.
for (const id of ['palette-input', 'palette-close', 'palette-list', 'palette', 'toast']) {
  ok(APP.includes(id), `client handles #${id}`);
}

console.log('controls per page:');
for (const row of table) console.log(`  ${row.page.padEnd(56)} ${String(row.controls).padStart(3)} controls, ${row.failed} failing`);
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.log('\nfailures:');
  failures.forEach((line) => console.log(`  - ${line}`));
  process.exit(1);
}
console.log('every rendered control has a job');
