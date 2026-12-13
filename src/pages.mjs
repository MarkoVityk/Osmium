import { layout, icon, escapeHtml, searchForm } from './layout.mjs';
import { searchGames, relatedTo } from './catalog.mjs';

const e = escapeHtml;

export const INITIAL_CARDS = 36;

export function gameCard(game, { lazy = true } = {}) {
  const media = game.thumb
    ? `<img src="${e(game.thumb)}" alt="" width="320" height="200"${lazy ? ' loading="lazy"' : ''} decoding="async">`
    : '<span class="game-blank" aria-hidden="true"></span>';
  return `<a class="game-card" href="/play/${e(game.id)}" data-id="${e(game.id)}">
    <span class="game-media">${media}</span>
    <span class="game-body"><span class="game-title">${e(game.name)}</span></span>
  </a>`;
}

export function gameRow(game, sub = '') {
  return `<a class="row" href="/play/${e(game.id)}" data-id="${e(game.id)}">
    <span class="row-body"><span class="row-title">${e(game.name)}</span>${sub ? `<span class="row-sub">${e(sub)}</span>` : ''}</span>
    <span class="row-action">play</span>
  </a>`;
}

export function catalogue(catalog, { q = '', filter = 'all', sort = 'az' } = {}) {
  const term = String(q || '').trim();
  let list = term ? searchGames(catalog, term, 5000) : catalog.games.slice();
  if (filter === 'art') list = list.filter((game) => game.thumb);
  if (filter === 'new') list = list.filter((game) => game.source === 'archive');
  if (sort === 'za') list.sort((a, b) => b.name.localeCompare(a.name, 'en'));
  else if (sort === 'cur') list.sort((a, b) => Number(b.source === 'curated') - Number(a.source === 'curated') || a.name.localeCompare(b.name, 'en'));
  else list.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return list;
}

export function home(catalog) {
  const { stats, picks, startHere } = catalog;
  const body = `
  <header class="head">
    <h1 class="t-display">${stats.total.toLocaleString('en-GB')} games.</h1>
    <p class="t-body muted">${stats.withArt} have artwork. Search a name, open the game, close the tab.</p>
  </header>
  <div class="home-search">${searchForm('', 'home-search', { large: true })}</div>
  <section class="section" id="recent-section" hidden>
    <div class="section-head"><h2>jump back in</h2><span class="t-label muted" id="recent-count"></span>
      <button class="link-btn" type="button" id="clear-recent">clear</button></div>
    <div class="rows" id="recent-rows"></div>
  </section>
  <section class="section" id="favourites-section" hidden>
    <div class="section-head"><h2>favourites</h2><span class="t-label muted" id="favourites-count"></span></div>
    <div class="rows" id="favourite-rows"></div>
  </section>
  <section class="section">
    <div class="section-head"><h2>chosen</h2><a class="link" href="/games?s=cur">see all</a></div>
    <div class="grid">${picks.map((game) => gameCard(game)).join('')}</div>
  </section>
  <section class="section">
    <div class="section-head"><h2>new additions</h2><a class="link" href="/games?f=new">see all</a></div>
    <div class="rows">${startHere.slice(0, 8).map((game) => gameRow(game)).join('')}</div>
  </section>`;
  return layout({ title: '', description: 'osmium is a small, fast arcade of 2,500 browser games, a proxy and a few apps.', path: '/', body, stats });
}

export function gamesPage(catalog, { q = '', filter = 'all', sort = 'az' } = {}) {
  const term = String(q || '').trim();
  const list = catalogue(catalog, { q: term, filter, sort });
  const initial = list.slice(0, INITIAL_CARDS);
  const params = new URLSearchParams();
  if (term) params.set('q', term);
  if (filter !== 'all') params.set('f', filter);
  if (sort !== 'az') params.set('s', sort);
  const query = params.toString();
  const chip = (value, label) => {
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete('f'); else next.set('f', value);
    const href = next.toString() ? `/games?${next}` : '/games';
    return `<a class="chip" href="${href}"${filter === value ? ' aria-current="true"' : ''}>${label}</a>`;
  };

  const body = `
  <header class="head">
    <h1 class="t-display">games</h1>
    <p class="t-body muted"><span id="catalogue-count">${list.length.toLocaleString('en-GB')}</span> ${term ? `matching “${e(term)}”` : 'in the catalogue'}${filter === 'art' ? ', with artwork' : ''}${filter === 'new' ? ', new additions' : ''}.</p>
  </header>
  <div class="toolbar">
    <form class="search" action="/games" method="get" role="search">
      ${icon('search', 'search-icon')}
      <input type="search" name="q" id="catalogue-search" value="${e(term)}" placeholder="game name" autocomplete="off" aria-label="search games">
      ${filter !== 'all' ? `<input type="hidden" name="f" value="${e(filter)}">` : ''}
      ${sort !== 'az' ? `<input type="hidden" name="s" value="${e(sort)}">` : ''}
      <button class="btn btn-primary" type="submit">search</button>
    </form>
    <div class="chips">${chip('all', 'all')}${chip('art', 'with artwork')}${chip('new', 'new')}</div>
    <form class="sort-form" action="/games" method="get">
      ${term ? `<input type="hidden" name="q" value="${e(term)}">` : ''}
      ${filter !== 'all' ? `<input type="hidden" name="f" value="${e(filter)}">` : ''}
      <select class="select" name="s" id="catalogue-sort" aria-label="sort order">
        <option value="az"${sort === 'az' ? ' selected' : ''}>a to z</option>
        <option value="za"${sort === 'za' ? ' selected' : ''}>z to a</option>
        <option value="cur"${sort === 'cur' ? ' selected' : ''}>chosen first</option>
      </select>
    </form>
  </div>
  <div class="grid" id="catalogue" data-rows="6" data-reserve="1" data-offset="${initial.length}" data-total="${list.length}" data-query="${e(query)}">
    ${initial.map((game, i) => gameCard(game, { lazy: i > 7 })).join('')}
  </div>
  <div class="sentinel" id="feed-sentinel" aria-hidden="true"></div>
  <p class="feed-line" id="feed-loading" hidden>loading more…</p>
  <p class="feed-line" id="feed-end"${list.length > initial.length ? ' hidden' : ''}>no more games.</p>
  <p class="feed-line" id="feed-error" hidden>the next batch did not load. <button class="link-btn" type="button" id="feed-retry">try again</button></p>
  ${list.length === 0 ? `<div class="empty"><h2 class="t-body">no games match that.</h2><p class="t-small muted">the search reads every name in the catalogue. try a shorter word.</p><a class="btn" href="/games">clear search</a></div>` : ''}`;
  return layout({ title: 'games', description: `browse ${catalog.stats.total} browser games on osmium.`, path: '/games', body, stats: catalog.stats });
}

function playerState(kind, game) {
  if (kind === 'error') {
    return `<div class="player-state" id="player-error" hidden>
      <p class="t-body">this game did not load.</p>
      <div class="row-actions">
        <button class="btn" type="button" id="player-retry">try again</button>
        <a class="btn" href="${e(game.url)}" target="_blank" rel="noopener">open on its own</a>
      </div>
    </div>`;
  }
  return `<div class="player-state" id="player-loading"><p class="t-small muted">loading game…</p></div>`;
}

export function playPage(catalog, game) {
  const related = relatedTo(catalog, game, 6);
  const body = `
  <header class="head play-head">
    <div>
      <h1 class="t-display">${e(game.name)}</h1>
      <p class="t-small muted">${game.source === 'archive' ? 'new addition' : 'chosen'}${game.thumb ? ' · artwork' : ''}</p>
    </div>
    <div class="row-actions">
      <button class="btn" type="button" id="favourite" data-id="${e(game.id)}" data-name="${e(game.name)}" data-thumb="${e(game.thumb)}" aria-pressed="false">favourite</button>
    </div>
  </header>
  <div class="player" id="player">
    <div class="player-bar">
      <button class="link-btn" type="button" id="player-reload">reload</button>
      <button class="link-btn" type="button" id="player-restart">start over</button>
      <button class="link-btn" type="button" id="player-fullscreen">fullscreen</button>
      <a class="link-btn" href="${e(game.url)}" target="_blank" rel="noopener">open on its own</a>
    </div>
    <div class="player-frame">
      <iframe id="game-frame" src="${e(game.url)}" title="${e(game.name)}" allow="fullscreen; gamepad; autoplay; clipboard-read; clipboard-write" referrerpolicy="no-referrer"></iframe>
      ${playerState('loading', game)}
      ${playerState('error', game)}
    </div>
  </div>
  <dl class="details">
    <div class="detail"><dt>address</dt><dd><code>${e(game.url)}</code></dd></div>
    <div class="detail"><dt>keys</dt><dd>f favourite · shift f fullscreen · r reload</dd></div>
  </dl>
  <section class="section">
    <div class="section-head"><h2>next</h2><a class="link" href="/games">all games</a></div>
    <div class="rows">${related.map((item) => gameRow(item)).join('')}</div>
  </section>`;
  return layout({ title: game.name, description: `play ${game.name} on osmium.`, path: '/games', body, stats: catalog.stats });
}

export function appsPage(catalog) {
  const rows = catalog.apps.map((app) => {
    const external = /^https?:\/\//i.test(app.url);
    const href = external ? `/proxy?url=${encodeURIComponent(app.url)}` : app.url;
    const description = app.description === 'a third-party app from the catalogue.' ? '' : app.description;
    return `<a class="row" href="${href}"${external ? ` data-external-url="${e(app.url)}"` : ' target="_blank" rel="noopener"'}>
      <span class="row-body"><span class="row-title">${e(app.name)}</span>${description ? `<span class="row-sub">${e(description)}</span>` : ''}</span>
      <span class="row-action">open</span>
    </a>`;
  }).join('');
  const body = `
  <header class="head">
    <h1 class="t-display">apps</h1>
    <p class="t-body muted">sites and tools that run in a frame. some refuse to load, and the proxy page says so.</p>
  </header>
  <div class="rows apps-list">${rows}</div>
  <p class="t-small muted space-top">these are third-party services. none is hosted here.</p>`;
  return layout({ title: 'apps', path: '/apps', body, stats: catalog.stats });
}

const SHORTCUTS = [
  ['google', 'https://google.com/'],
  ['youtube', 'https://youtube.com/'],
  ['discord', 'https://discord.com/'],
  ['x', 'https://x.com/'],
  ['github', 'https://github.com/'],
  ['character.ai', 'https://c.ai/'],
  ['gemini', 'https://gemini.google.com/'],
  ['poki', 'https://poki.com/'],
];

export function proxyPage(catalog, target = '') {
  const raw = String(target || '').trim();
  const url = /^https?:\/\//i.test(raw) ? raw : '';
  const rejected = raw && !url;
  const body = `
  <header class="head">
    <h1 class="t-display">proxy</h1>
    <p class="t-body muted">open a site in this page. a site that blocks frames will not open, and this page will say so.</p>
  </header>
  <form class="search" action="/proxy" method="get" role="search">
    ${icon('globe', 'search-icon')}
    <input type="url" name="url" value="${e(url || (rejected ? '' : raw))}" placeholder="https://example.com" aria-label="address" autocomplete="off" required>
    <button class="btn btn-primary" type="submit">open</button>
  </form>
  <section class="section">
    <div class="section-head"><h2>shortcuts</h2></div>
    <div class="shortcut-list">${SHORTCUTS.map(([name, href]) => `<a class="link" href="/proxy?url=${encodeURIComponent(href)}">${name}</a>`).join('')}</div>
  </section>
  ${rejected ? '<p class="feed-line">that address is not allowed. use a full http or https address.</p>' : ''}
  ${url ? `<div class="player">
      <div class="player-bar"><span class="t-small muted">${e(url)}</span><a class="link-btn" href="${e(url)}" target="_blank" rel="noopener">open on its own</a></div>
      <div class="player-frame">
        <iframe id="proxy-frame" src="/reactive/embed.html#${encodeURIComponent(url)}" title="proxy frame" allow="fullscreen; clipboard-read; clipboard-write"></iframe>
        ${playerState('loading', { url })}
        <div class="player-state" id="player-error" hidden>
          <p class="t-body">this page did not open.</p>
          <div class="row-actions">
            <button class="btn" type="button" id="player-retry">try again</button>
            <a class="btn" href="${e(url)}" target="_blank" rel="noopener">open on its own</a>
          </div>
        </div>
      </div>
    </div>` : ''}`;
  return layout({ title: 'proxy', path: '/proxy', body, stats: catalog.stats });
}

export function settingsPage(catalog) {
  const seg = (name, values) => `<div class="seg" role="group" aria-label="${name}" data-setting="${name}">
    ${values.map(([value, label]) => `<button type="button" data-value="${value}" aria-pressed="false">${label}</button>`).join('')}
  </div>`;
  const body = `
  <header class="head">
    <h1 class="t-display">settings</h1>
    <p class="t-body muted">these choices stay in this browser. there is no account and nothing is sent to a server.</p>
  </header>
  <section class="group">
    <h2 class="group-title">appearance</h2>
    <div class="setting">
      <span class="setting-label"><strong>theme</strong><span>light, dark, or the system setting</span></span>
      ${seg('theme', [['system', 'system'], ['light', 'light'], ['dark', 'dark']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong>text size</strong><span>interface text, not games</span></span>
      ${seg('text', [['small', 'small'], ['default', 'default'], ['large', 'large']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong>density</strong><span>how many cards fit on one screen</span></span>
      ${seg('density', [['comfortable', 'comfortable'], ['compact', 'compact']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong>motion</strong><span>transitions and the loading rule</span></span>
      ${seg('motion', [['full', 'full'], ['reduced', 'reduced']])}
    </div>
  </section>
  <section class="group">
    <h2 class="group-title">behaviour</h2>
    <div class="setting">
      <span class="setting-label"><strong>external apps</strong><span>links on the apps page</span></span>
      ${seg('external', [['frame', 'in a frame'], ['tab', 'new tab']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong>recent games</strong><span>the “jump back in” list on the home page</span></span>
      ${seg('history', [['on', 'on'], ['off', 'off']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong id="data-count">nothing saved</strong><span>recent games and favourites</span></span>
      <button class="btn" type="button" id="clear-data">clear</button>
    </div>
  </section>
  <section class="group">
    <h2 class="group-title">keyboard</h2>
    <table class="shortcuts">
      <tr><td>quick search</td><td>ctrl k or /</td></tr>
      <tr><td>go home</td><td>g h</td></tr>
      <tr><td>go to games</td><td>g g</td></tr>
      <tr><td>go to apps</td><td>g a</td></tr>
      <tr><td>go to settings</td><td>g s</td></tr>
      <tr><td>toggle theme</td><td>t</td></tr>
      <tr><td>favourite a game</td><td>f</td></tr>
      <tr><td>fullscreen a game</td><td>shift f</td></tr>
      <tr><td>reload a game</td><td>r</td></tr>
    </table>
  </section>`;
  return layout({ title: 'settings', path: '/settings', body, stats: catalog.stats });
}

export function privacyPage(catalog) {
  const body = `
  <header class="head">
    <h1 class="t-display">privacy and terms</h1>
    <p class="t-small muted">last updated december 2026.</p>
  </header>
  <div class="prose">
    <h2>what this site collects</h2>
    <p>the site keeps no server-side profile of you. the old build loaded google analytics and adsense; this build loads neither. there is no analytics cookie and no third-party script on these pages.</p>
    <p>your browser stores recent games, favourites and settings in local storage. that stays on your device, and the settings page can clear it.</p>
    <h2>games and apps</h2>
    <p>games are third-party builds. when you open one it runs in a frame and may use its own storage, its own network requests and its own rules. osmium does not control those builds and does not receive their data.</p>
    <p>apps and sites opened through the proxy are third-party services. their own privacy policies apply.</p>
    <h2>copyright</h2>
    <p>the code and design of this site belong to marko vityk. game content in <code>g/</code>, <code>n/</code> and <code>reactive/</code> belongs to its original creators and keeps its original licence.</p>
    <p>if you own a work on this site and believe it is used without permission, write to <a class="link" href="mailto:contactosmium@duck.com">contactosmium@duck.com</a> with the address of the page and a description of the work. the page will be reviewed and removed when the claim is valid.</p>
    <h2>terms</h2>
    <p>use the site at your own risk. it is offered as it is, with no guarantee that a game will load or keep working. third-party games carry their own terms.</p>
    <p>you are responsible for following the rules of your school, workplace or network.</p>
    <h2>contact</h2>
    <p><a class="link" href="mailto:contactosmium@duck.com">contactosmium@duck.com</a></p>
  </div>`;
  return layout({ title: 'privacy', path: '/privacy', body, stats: catalog.stats, narrow: true });
}

export function aboutPage(catalog) {
  const body = `
  <header class="head">
    <h1 class="t-display">about</h1>
    <p class="t-small muted">same games, one address each, one small page.</p>
  </header>
  <div class="prose">
    <p>osmium is a free arcade of ${catalog.stats.total.toLocaleString('en-GB')} browser games: ${catalog.stats.curated} chosen entries with artwork and ${catalog.stats.archive.toLocaleString('en-GB')} archived builds.</p>
    <h2>what changed</h2>
    <p>the old site was one 1,872-line page with a 1.6 mb logo, two analytics scripts and a canvas animation on every frame. this build inlines one stylesheet, loads one small script and one local font, and makes no third-party request on its own pages.</p>
    <p>search reads the whole catalogue. every game has an address, so a link, a reload and the back button work. the catalogue loads as one feed.</p>
    <h2>the games</h2>
    <p>games are third-party builds. they are not owned by marko vityk and keep their original licences; <code>g/README.md</code> says this too. nothing under <code>g/</code>, <code>n/</code> or <code>reactive/</code> was rewritten.</p>
    <h2>the code</h2>
    <p>site code and design: all rights reserved, marko vityk. the typeface is figtree, under the sil open font licence; the licence file sits next to the font in <code>src/assets/</code>.</p>
    <h2>contact</h2>
    <p><a class="link" href="mailto:contactosmium@duck.com">contactosmium@duck.com</a></p>
  </div>`;
  return layout({ title: 'about', path: '/about', body, stats: catalog.stats, narrow: true });
}

export function notFound(catalog) {
  const body = `
  <header class="head">
    <h1 class="t-display">not here.</h1>
    <p class="t-body muted">the address may be old, or the game may have been removed.</p>
  </header>
  ${searchForm('', 'notfound-search')}
  <p class="space-top"><a class="link" href="/games">open the catalogue</a></p>`;
  return layout({ title: 'not found', path: '/', body, stats: catalog.stats });
}
