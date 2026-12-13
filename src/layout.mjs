// One shell for every page. The CSS is inlined, so first paint needs no
// stylesheet request. Only one small script is deferred.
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
  back: '<path d="M15 5l-7 7 7 7"/>',
  forward: '<path d="M9 5l7 7-7 7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>',
  command: '<path d="M9 6a2 2 0 1 0-2 2h10a2 2 0 1 0-2-2v10a2 2 0 1 0 2-2H7a2 2 0 1 0 2 2z"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  alert: '<circle cx="12" cy="12" r="8"/><path d="M12 8v5M12 16h.01"/>',
  keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
};

export function icon(name, cls = 'nav-icon') {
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

export function layout({ title, description, path: current = '/', body, stats, noSearch = false }) {
  const fullTitle = title ? `${title} · osmium` : 'osmium · browser games';
  const nav = NAV.map(([href, iconName, label]) => `
      <a class="nav-link" href="${href}" aria-label="${label}"${current === href ? ' aria-current="page"' : ''}>${icon(iconName)}<span>${label}</span></a>`).join('');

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
<div class="shell">
  <header class="rail">
    <a class="brand" href="/">
      <span class="brand-mark">${icon('command', 'brand-icon')}</span>
      <span class="brand-text"><span class="brand-name">osmium</span><br><span class="brand-note">a small arcade</span></span>
    </a>
    <nav class="nav" aria-label="main">
      <span class="nav-label">play</span>${nav}
    </nav>
    <div class="rail-foot">
      <a class="nav-link" href="/privacy"><span>privacy</span></a>
      <a class="nav-link" href="/about"><span>about</span></a>
    </div>
  </header>
  <div class="stage">
    <div class="topbar">
      <span class="topbar-title">${stats ? `${stats.total.toLocaleString('en-GB')} games · ${stats.withArt} with artwork` : ''}</span>
      ${noSearch ? '' : `<form class="search" action="/games" method="get" role="search">
        ${icon('search')}
        <input type="search" name="q" id="site-search" placeholder="search games" autocomplete="off" aria-label="search games">
        <kbd class="kbd">/</kbd>
        <button class="btn-submit" type="submit">search</button>
      </form>`}
      <div class="topbar-actions">
        <button class="btn btn-icon" type="button" id="palette-open" title="quick search (control k)" aria-label="quick search">${icon('search', 'btn-icon')}</button>
        <button class="btn btn-icon" type="button" id="theme-toggle" title="change theme" aria-label="change theme">${icon('moon', 'btn-icon')}</button>
      </div>
    </div>
    <main id="main">${body}</main>
    <footer class="footer">
      <span>osmium · static arcade</span><span class="sep"></span>
      <span>${stats ? `${stats.total.toLocaleString('en-GB')} games` : ''}</span><span class="sep"></span>
      <a href="/games">catalogue</a>
      <a href="/privacy">privacy</a>
      <a href="/about">about</a>
      <a href="mailto:contactosmium@duck.com">contact</a>
      <span class="sep"></span>
      <span>third-party games keep their own licences</span>
    </footer>
  </div>
</div>
<dialog class="palette" id="palette" aria-label="quick search">
  <div class="palette-row">${icon('search', 'btn-icon')}
    <input type="search" id="palette-input" placeholder="search every game" aria-label="search every game" autocomplete="off">
    <button class="close-x" type="button" id="palette-close" aria-label="close">esc</button>
  </div>
  <div class="palette-list" id="palette-list" role="listbox" aria-label="results"></div>
  <div class="palette-foot"><span>enter to open</span><span>esc to close</span><span>↑ ↓ to move</span></div>
</dialog>
<div class="toast" id="toast" role="status" hidden></div>
</body>
</html>`;
}

export function searchForm(value = '', id = 'q') {
  return `<form class="search" action="/games" method="get" role="search">
    ${icon('search')}
    <input type="search" name="q" id="${id}" value="${escapeHtml(value)}" placeholder="search games" autocomplete="off" aria-label="search games">
    <button class="btn-submit" type="submit">search</button>
  </form>`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
