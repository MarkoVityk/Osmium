// One shell for every page. CSS is inlined, so first paint needs no stylesheet
// request. The only navigation is the bottom dock; there is no top bar.
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'src/assets/app.css'), 'utf8');

export const ICONS = {
  home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z"/>',
  games: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  apps: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.4 2.5 13.6 0 16-2.5-2.4-2.5-13.6 0-16z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  star: '<path d="m12 4 2.4 5 5.6.7-4 3.9 1 5.4-5-2.7-5 2.7 1-5.4-4-3.9 5.6-.7z"/>',
  expand: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
};

export function icon(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

const NAV = [
  ['/', 'home', 'home'],
  ['/games', 'games', 'games'],
  ['/apps', 'apps', 'apps'],
  ['/proxy', 'globe', 'proxy'],
  ['/settings', 'settings', 'settings'],
];

const BOOT = `(function(){try{var s=JSON.parse(localStorage.getItem('osmium.settings')||'{}');var d=window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=(s.theme==='light'||s.theme==='dark')?s.theme:(d?'dark':'light');if(s.text)document.documentElement.dataset.text=s.text;if(s.density)document.documentElement.dataset.density=s.density;if(s.motion==='reduced')document.documentElement.dataset.motion='reduced';}catch(e){}})();`;

export function layout({ title, description, path: current = '/', body, stats, narrow = false }) {
  const fullTitle = title ? `${title} · osmium` : 'osmium · browser games';
  const dock = NAV.map(([href, iconName, label]) => `<a class="dock-link" href="${href}"${current === href ? ' aria-current="page"' : ''}>${icon(iconName, 'dock-icon')}<span>${label}</span></a>`).join('');
  const count = stats ? `${stats.total.toLocaleString('en-GB')} games` : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f1f3f4" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#202124" media="(prefers-color-scheme: dark)">
<title>${fullTitle}</title>
<meta name="description" content="${description || 'osmium is a small, fast arcade of 2,500 browser games, a proxy and a few apps.'}">
<link rel="preload" href="/assets/figtree.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">
<script>${BOOT}</script>
<style>${css}</style>
<script defer src="/assets/app.js"></script>
</head>
<body>
<a class="skip" href="#main">skip to content</a>
<main id="main" class="page${narrow ? ' measure' : ''}">
${body}
</main>
<footer class="foot">
  <a href="/">osmium</a>
  <span>${count}</span>
  <a href="/privacy">privacy</a>
  <a href="/about">about</a>
  <a href="mailto:contactosmium@duck.com">contact</a>
</footer>
<nav class="dock" aria-label="main">${dock}</nav>
<dialog class="palette" id="palette" aria-label="quick search">
  <div class="palette-row">
    <input type="search" id="palette-input" placeholder="search every game" aria-label="search every game" autocomplete="off">
    <button class="btn btn-quiet" type="button" id="palette-close">close</button>
  </div>
  <div class="palette-list" id="palette-list" role="listbox" aria-label="results"></div>
</dialog>
<div class="toast" id="toast" role="status" hidden></div>
</body>
</html>`;
}

export function searchForm(value = '', id = 'q', { large = false } = {}) {
  return `<form class="search${large ? ' search-large' : ''}" action="/games" method="get" role="search">
    ${icon('search', 'search-icon')}
    <input type="search" name="q" id="${id}" value="${escapeHtml(value)}" placeholder="game name" autocomplete="off" aria-label="search games">
    <button class="btn btn-primary" type="submit">search</button>
  </form>`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
