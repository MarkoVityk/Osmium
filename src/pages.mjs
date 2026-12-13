import { layout, icon, escapeHtml, searchForm } from './layout.mjs';
import { searchGames, relatedTo } from './catalog.mjs';

const e = escapeHtml;

function monogram(name) {
  const letters = String(name || '?')
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  return `<span class="monogram" aria-hidden="true">${e(letters.toLowerCase() || '?')}</span>`;
}

export function gameCard(game) {
  const media = game.thumb
    ? `<img src="${e(game.thumb)}" alt="" width="320" height="200" loading="lazy" decoding="async">`
    : monogram(game.name);
  return `<a class="card" href="/play/${e(game.id)}" data-id="${e(game.id)}">
    <span class="card-media">${media}</span>
    <span class="card-body">
      <span class="card-title">${e(game.name)}</span>
      <span class="card-meta">${game.source === 'archive' ? 'new' : 'game'}${game.thumb ? ' · artwork' : ''}</span>
    </span>
  </a>`;
}

export function gameRow(game, sub = '') {
  const media = game.thumb
    ? `<img src="${e(game.thumb)}" alt="" width="38" height="38" loading="lazy" decoding="async">`
    : `<span aria-hidden="true">${e((game.name[0] || '?').toLowerCase())}</span>`;
  return `<a class="row" href="/play/${e(game.id)}" data-id="${e(game.id)}">
    <span class="row-media">${media}</span>
    <span class="row-body">
      <span class="row-title">${e(game.name)}</span>
      <span class="row-sub">${e(sub || (game.source === 'archive' ? 'new addition' : 'ready to play'))}</span>
    </span>
    <span class="row-action">play ${icon('arrow')}</span>
  </a>`;
}

export function home(catalog) {
  const { stats, picks, startHere } = catalog;
  const body = `
  <section class="hero">
    <p class="eyebrow">osmium · ${stats.total.toLocaleString('en-GB')} games</p>
    <h1 class="title">a small arcade for a short break.</h1>
    <p class="lede">search the catalogue, open a game, close the tab. no accounts, no feed, one page.</p>
    <div class="hero-search">${searchForm('', 'home-search')}</div>
    <div class="hero-meta">
      <span>${stats.curated} chosen games</span>
      <span class="dot"></span>
      <span>${stats.archive.toLocaleString('en-GB')} archived builds</span>
      <span class="dot"></span>
      <span>${stats.withArt} with artwork</span>
      <span class="dot"></span>
      <span>${icon('keyboard', 'nav-icon')} press <kbd class="kbd">ctrl</kbd> <kbd class="kbd">k</kbd> to search</span>
    </div>
  </section>

  <section class="section" id="recent-section" hidden>
    <div class="section-head"><h2>jump back in</h2><span class="count" id="recent-count"></span><a class="more" href="/games">all games</a></div>
    <div class="rows" id="recent-rows"></div>
  </section>

  <section class="section" id="favourites-section" hidden>
    <div class="section-head"><h2>favourites</h2><span class="count" id="favourites-count"></span><a class="more" href="/settings">manage</a></div>
    <div class="rows" id="favourite-rows"></div>
  </section>

  <section class="section">
    <div class="section-head"><h2>start here</h2><span class="count">${picks.length} picks</span><a class="more" href="/games?s=cur">browse the catalogue</a></div>
    <div class="grid">${picks.map(gameCard).join('')}</div>
  </section>

  <div class="split section">
    <section>
      <div class="section-head"><h2>new additions</h2><span class="count">recent archive</span></div>
      <div class="rows">${startHere.slice(0, 8).map((game) => gameRow(game)).join('')}</div>
    </section>
    <section class="stack">
      <div class="section-head"><h2>the shape of it</h2></div>
      <div class="stats">
        <div class="stat"><strong>${stats.total.toLocaleString('en-GB')}</strong><span>games in the catalogue</span></div>
        <div class="stat"><strong>${stats.withArt}</strong><span>with artwork</span></div>
        <div class="stat"><strong>${stats.apps}</strong><span>apps</span></div>
      </div>
      <p class="note">every game is a third-party build. it runs in a frame on this page, and keeps its own licence.</p>
      <div class="stack">
        <a class="row" href="/games?f=art"><span class="row-body"><span class="row-title">games with artwork</span><span class="row-sub">the good-looking half</span></span><span class="row-action">${icon('arrow')}</span></a>
        <a class="row" href="/games?f=new"><span class="row-body"><span class="row-title">archive only</span><span class="row-sub">${stats.archive.toLocaleString('en-GB')} builds without artwork</span></span><span class="row-action">${icon('arrow')}</span></a>
        <a class="row" href="/apps"><span class="row-body"><span class="row-title">apps</span><span class="row-sub">a short list of things that are not games</span></span><span class="row-action">${icon('arrow')}</span></a>
      </div>
    </section>
  </div>`;
  return layout({ title: '', description: 'osmium is a small, fast arcade of 2,500 browser games, a proxy and a few apps.', path: '/', body, stats, noSearch: true });
}

export function gamesPage(catalog, { q = '', filter = 'all', sort = 'az', page = 1 } = {}) {
  const term = String(q || '').trim();
  let list = term ? searchGames(catalog, term, 5000) : catalog.games.slice();
  if (filter === 'art') list = list.filter((game) => game.thumb);
  if (filter === 'new') list = list.filter((game) => game.source === 'archive');
  if (sort === 'za') list.sort((a, b) => b.name.localeCompare(a.name, 'en'));
  else if (sort === 'cur') list.sort((a, b) => Number(b.source === 'curated') - Number(a.source === 'curated') || a.name.localeCompare(b.name, 'en'));
  else list.sort((a, b) => a.name.localeCompare(b.name, 'en'));

  const perPage = 60;
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const slice = list.slice((current - 1) * perPage, current * perPage);
  const query = (nextPage) => {
    const params = new URLSearchParams();
    if (term) params.set('q', term);
    if (filter !== 'all') params.set('f', filter);
    if (sort !== 'az') params.set('s', sort);
    if (nextPage > 1) params.set('page', String(nextPage));
    const value = params.toString();
    return value ? `/games?${value}` : '/games';
  };

  const empty = `<div class="empty">
      <h3>no games match “${e(term || 'that filter')}”.</h3>
      <p>the search reads every name in the catalogue, not just the first page. try a shorter word, or clear the filters.</p>
      <a class="btn" href="/games">clear search and filters</a>
    </div>`;

  const body = `
  <div class="page-head">
    <p class="eyebrow">catalogue</p>
    <h1 class="title">games</h1>
    <p class="lede">${catalog.stats.total.toLocaleString('en-GB')} games, ${catalog.stats.withArt} with artwork. every one opens on its own page.</p>
  </div>
  <div class="toolbar">
    <form class="search" action="/games" method="get" role="search">
      ${icon('search')}
      <input type="search" name="q" value="${e(term)}" placeholder="search games" autocomplete="off" aria-label="search games">
      ${filter !== 'all' ? `<input type="hidden" name="f" value="${e(filter)}">` : ''}
      ${sort !== 'az' ? `<input type="hidden" name="s" value="${e(sort)}">` : ''}
      <button class="btn-submit" type="submit">search</button>
    </form>
    <div class="chips" role="group" aria-label="filter">
      <a class="chip" href="/games${term ? `?q=${encodeURIComponent(term)}` : ''}"${filter === 'all' ? ' aria-current="page"' : ''}>all</a>
      <a class="chip" href="/games?f=art${term ? `&q=${encodeURIComponent(term)}` : ''}"${filter === 'art' ? ' aria-current="page"' : ''}>with artwork</a>
      <a class="chip" href="/games?f=new${term ? `&q=${encodeURIComponent(term)}` : ''}"${filter === 'new' ? ' aria-current="page"' : ''}>new</a>
    </div>
    <form action="/games" method="get">
      ${term ? `<input type="hidden" name="q" value="${e(term)}">` : ''}
      ${filter !== 'all' ? `<input type="hidden" name="f" value="${e(filter)}">` : ''}
      <select class="select" name="s" aria-label="sort order" onchange="this.form.submit()">
        <option value="az"${sort === 'az' ? ' selected' : ''}>a to z</option>
        <option value="za"${sort === 'za' ? ' selected' : ''}>z to a</option>
        <option value="cur"${sort === 'cur' ? ' selected' : ''}>chosen first</option>
      </select>
    </form>
    <span class="result-count">${list.length.toLocaleString('en-GB')} result${list.length === 1 ? '' : 's'}${term ? ` for “${e(term)}”` : ''}</span>
  </div>
  ${slice.length ? `<div class="grid">${slice.map(gameCard).join('')}</div>` : empty}
  <div class="toolbar" style="margin-top:22px;margin-bottom:0">
    ${current > 1 ? `<a class="btn" href="${query(current - 1)}">${icon('back')} previous</a>` : ''}
    <span class="result-count">page ${current} of ${pages}</span>
    ${current < pages ? `<a class="btn" href="${query(current + 1)}" style="margin-left:auto">next ${icon('arrow')}</a>` : ''}
  </div>`;
  return layout({ title: 'games', description: `browse ${catalog.stats.total} browser games on osmium.`, path: '/games', body, stats: catalog.stats });
}

function playerState(kind, game) {
  if (kind === 'error') {
    return `<div class="empty error" id="player-error" hidden>
      <h3>this game did not load.</h3>
      <p>the frame stayed empty for 12 seconds. the build may be offline, or it may refuse to run in a frame.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" type="button" id="player-retry">${icon('refresh')} try again</button>
        <a class="btn" href="${e(game.url)}" target="_blank" rel="noopener">${icon('external')} open on its own</a>
      </div>
    </div>`;
  }
  return `<div class="player-state" id="player-loading">
      <div class="loader" aria-hidden="true"></div>
      <p>loading game…</p>
    </div>`;
}

export function playPage(catalog, game) {
  const related = relatedTo(catalog, game, 6);
  const body = `
  <div class="page-head" style="margin-bottom:8px">
    <p class="eyebrow"><a href="/games">games</a> · ${game.source === 'archive' ? 'new addition' : 'chosen'}</p>
  </div>
  <div class="game-head">
    <div class="title-sm" style="flex:1;min-width:220px">
      <h1 class="title" style="font-size:28px">${e(game.name)}</h1>
      <p class="small muted">${game.thumb ? 'with artwork' : 'no artwork'} · ${game.source === 'archive' ? 'archive build' : 'catalogue pick'}</p>
    </div>
    <div class="actions">
      <button class="btn" type="button" id="favourite" data-id="${e(game.id)}" data-name="${e(game.name)}" data-thumb="${e(game.thumb)}" aria-pressed="false">${icon('star')} <span>favourite</span></button>
      <button class="btn btn-icon" type="button" id="player-fullscreen" title="fullscreen" aria-label="fullscreen">${icon('expand')}</button>
      <a class="btn btn-icon" href="${e(game.url)}" target="_blank" rel="noopener" title="open in a new tab" aria-label="open in a new tab">${icon('external')}</a>
    </div>
  </div>
  <div class="player" id="player">
    <div class="player-bar">
      <span class="crumb">osmium.network / play / ${e(game.id)}</span>
      <button class="btn btn-quiet" type="button" id="player-reload">${icon('refresh')} reload</button>
      <button class="btn btn-quiet" type="button" id="player-restart">${icon('play')} start over</button>
    </div>
    <div class="player-frame">
      <iframe id="game-frame" src="${e(game.url)}" title="${e(game.name)}" allow="fullscreen; gamepad; autoplay; clipboard-read; clipboard-write" referrerpolicy="no-referrer"></iframe>
      ${playerState('loading', game)}
      ${playerState('error', game)}
    </div>
  </div>
  <dl class="detail-grid">
    <div class="detail"><dt>source</dt><dd>${game.source === 'archive' ? 'archive build, no artwork' : 'curated catalogue entry'}</dd></div>
    <div class="detail"><dt>address</dt><dd><code>${e(game.url)}</code></dd></div>
    <div class="detail"><dt>shortcut</dt><dd><kbd class="kbd">f</kbd> favourite · <kbd class="kbd">shift</kbd> <kbd class="kbd">f</kbd> fullscreen · <kbd class="kbd">r</kbd> reload</dd></div>
  </dl>
  <section class="section">
    <div class="section-head"><h2>next</h2><span class="count">six more like it</span><a class="more" href="/games">all games</a></div>
    <div class="rows">${related.map((item) => gameRow(item)).join('')}</div>
  </section>`;
  return layout({ title: game.name, description: `play ${game.name} on osmium.`, path: '/games', body, stats: catalog.stats });
}

export function appsPage(catalog) {
  const rows = catalog.apps.map((app) => `<a class="row" href="/proxy?url=${encodeURIComponent(app.url)}" data-external-url="${e(app.url)}">
      <span class="row-media">${monogram(app.name)}</span>
      <span class="row-body"><span class="row-title">${e(app.name)}</span><span class="row-sub">${e(app.description)}</span></span>
      <span class="row-action">open ${icon('external')}</span>
    </a>`).join('');
  const body = `
  <div class="page-head">
    <p class="eyebrow">not games</p>
    <h1 class="title">apps</h1>
    <p class="lede">a short list of sites and tools that need a frame. some of them refuse to load inside one, and the page will say so.</p>
  </div>
  <div class="rows">${rows}</div>
  <p class="note" style="margin-top:18px">these are third-party services. nothing here is hosted by osmium.</p>`;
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
  const letters = (name) => `<span class="monogram" aria-hidden="true">${e(name[0])}</span>`;
  const body = `
  <div class="page-head">
    <p class="eyebrow">frame</p>
    <h1 class="title">proxy</h1>
    <p class="lede">open a site inside this page through the existing proxy. it is a frame, not a mirror: a site that blocks frames will not open, and the page will say so.</p>
  </div>
  <form class="search" action="/proxy" method="get" style="height:48px;max-width:640px">
    ${icon('globe')}
    <input type="url" name="url" value="${e(url || (rejected ? '' : raw))}" placeholder="https://example.com" aria-label="address" autocomplete="off" required>
    <button class="btn-submit" type="submit">open</button>
  </form>
  <section class="section">
    <div class="section-head"><h2>shortcuts</h2><span class="count">${SHORTCUTS.length}</span></div>
    <div class="shortcut-list">${SHORTCUTS.map(([name, href]) => `<a class="shortcut-tile" href="/proxy?url=${encodeURIComponent(href)}">${letters(name)}<span>${name}</span></a>`).join('')}</div>
  </section>
  ${rejected ? `<div class="empty error" style="margin-top:22px"><h3>that address is not allowed.</h3><p>the proxy opens http and https addresses only. use the full address, including https://.</p></div>` : ''}
  ${url ? `<div class="proxy-frame player">
      <div class="player-bar"><span class="crumb">${e(url)}</span><a class="btn btn-quiet" href="${e(url)}" target="_blank" rel="noopener">${icon('external')} open directly</a></div>
      <div class="player-frame">
        <iframe id="proxy-frame" src="/reactive/embed.html#${encodeURIComponent(url)}" title="proxy frame" allow="fullscreen; clipboard-read; clipboard-write"></iframe>
        ${playerState('loading', { url })}
        <div class="empty error" id="player-error" hidden>
          <h3>this page did not open.</h3>
          <p>the site refused the frame, blocked the proxy, or stayed empty for 12 seconds.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" type="button" id="player-retry">${icon('refresh')} try again</button>
            <a class="btn" href="${e(url)}" target="_blank" rel="noopener">${icon('external')} open directly</a>
          </div>
        </div>
      </div>
    </div>` : `<div class="empty" style="margin-top:22px">
      <h3>no address yet.</h3>
      <p>type an address above, or pick a shortcut. the frame appears here.</p>
    </div>`}`;
  return layout({ title: 'proxy', path: '/proxy', body, stats: catalog.stats });
}

export function settingsPage(catalog) {
  const seg = (name, values) => `<div class="seg" role="group" aria-label="${name}" data-setting="${name}">
    ${values.map(([value, label]) => `<button type="button" data-value="${value}" aria-pressed="false">${label}</button>`).join('')}
  </div>`;
  const body = `
  <div class="page-head">
    <p class="eyebrow">this browser</p>
    <h1 class="title">settings</h1>
    <p class="lede">these choices stay in this browser. nothing is sent to a server, and there is no account to sign in to.</p>
  </div>
  <div class="panel">
    <div class="panel-head"><h2>appearance</h2><p>the theme follows the system until you pick one.</p></div>
    <div class="setting">
      <span class="setting-label"><strong>theme</strong><span>light, dark, or the system setting</span></span>
      ${seg('theme', [['system', 'system'], ['light', 'light'], ['dark', 'dark']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong>text size</strong><span>interface text, not games</span></span>
      ${seg('text', [['small', 'small'], ['default', 'default'], ['large', 'large']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong>density</strong><span>how much fits on one screen</span></span>
      ${seg('density', [['comfortable', 'comfortable'], ['compact', 'compact']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong>motion</strong><span>the loading rule and hover movement</span></span>
      ${seg('motion', [['full', 'full'], ['reduced', 'reduced']])}
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><h2>behaviour</h2><p>what happens when you open a game or an app.</p></div>
    <div class="setting">
      <span class="setting-label"><strong>external apps</strong><span>links on the apps page</span></span>
      ${seg('external', [['frame', 'in a frame'], ['tab', 'new tab']])}
    </div>
    <div class="setting">
      <span class="setting-label"><strong>keep recent games</strong><span>the “jump back in” list on the home page</span></span>
      ${seg('history', [['on', 'on'], ['off', 'off']])}
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><h2>your data</h2><p>recent games and favourites are kept in local storage only.</p></div>
    <div class="setting">
      <span class="setting-label"><strong id="data-count">nothing saved yet</strong><span>recent games and favourites</span></span>
      <button class="btn" type="button" id="clear-data">clear</button>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><h2>keyboard</h2><p>these work on every page.</p></div>
    <div class="setting" style="display:block">
      <table class="shortcuts">
        <tr><td>open quick search</td><td><kbd class="kbd">ctrl</kbd> <kbd class="kbd">k</kbd> or <kbd class="kbd">/</kbd></td></tr>
        <tr><td>go home</td><td><kbd class="kbd">g</kbd> then <kbd class="kbd">h</kbd></td></tr>
        <tr><td>go to games</td><td><kbd class="kbd">g</kbd> then <kbd class="kbd">g</kbd></td></tr>
        <tr><td>go to apps</td><td><kbd class="kbd">g</kbd> then <kbd class="kbd">a</kbd></td></tr>
        <tr><td>go to settings</td><td><kbd class="kbd">g</kbd> then <kbd class="kbd">s</kbd></td></tr>
        <tr><td>toggle theme</td><td><kbd class="kbd">t</kbd></td></tr>
        <tr><td>favourite a game</td><td><kbd class="kbd">f</kbd></td></tr>
        <tr><td>fullscreen a game</td><td><kbd class="kbd">shift</kbd> <kbd class="kbd">f</kbd></td></tr>
      </table>
    </div>
  </div>
  <p class="note">settings are applied before the page paints, so a dark theme never flashes light.</p>`;
  return layout({ title: 'settings', path: '/settings', body, stats: catalog.stats });
}

export function privacyPage(catalog) {
  const body = `
  <div class="page-head">
    <p class="eyebrow">the rules</p>
    <h1 class="title">privacy and terms</h1>
    <p class="lede">last updated december 2026. osmium has no accounts, no comments, no newsletter and no advertising.</p>
  </div>
  <div class="prose">
    <h2>what this site collects</h2>
    <p>the site itself keeps no server-side profile of you. the old build loaded google analytics and adsense; this build loads neither. there is no cookie for analytics, and no third-party script on the osmium pages.</p>
    <p>your browser stores recent games, favourites and settings in local storage. that stays on your device. the settings page can clear it.</p>
    <h2>games and apps</h2>
    <p>games are third-party builds. when you open one, it runs in a frame and may use its own storage, its own network requests, and its own rules. osmium does not control those builds and does not receive their data.</p>
    <p>apps on the apps page and sites opened through the proxy are third-party services. their own privacy policies apply.</p>
    <h2>copyright</h2>
    <p>the code and design of this site belong to marko vityk. game content in <code>g/</code>, <code>n/</code> and <code>reactive/</code> belongs to its original creators and keeps its original licence.</p>
    <p>if you own a work on this site and believe it is used without permission, write to <a class="text-link" href="mailto:contactosmium@duck.com">contactosmium@duck.com</a> with the address of the page and a description of the work. the page will be reviewed and removed when the claim is valid.</p>
    <h2>terms</h2>
    <p>use the site at your own risk. it is offered as it is, with no guarantee that a game will load or that a build will keep working. third-party games carry their own terms.</p>
    <p>you are responsible for following the rules of your school, workplace or network. nothing here is designed to break them.</p>
    <h2>availability</h2>
    <p>games may be added or removed at any time. the catalogue is a list of links, not a promise.</p>
    <h2>contact</h2>
    <p><a class="text-link" href="mailto:contactosmium@duck.com">contactosmium@duck.com</a></p>
  </div>`;
  return layout({ title: 'privacy', path: '/privacy', body, stats: catalog.stats });
}

export function aboutPage(catalog) {
  const body = `
  <div class="page-head">
    <p class="eyebrow">about</p>
    <h1 class="title">a smaller osmium.</h1>
    <p class="lede">same games, same proxy, one page at a time.</p>
  </div>
  <div class="split">
    <div class="prose">
      <p>osmium is a free arcade of ${catalog.stats.total.toLocaleString('en-GB')} browser games. the catalogue mixes ${catalog.stats.curated} chosen entries with artwork and ${catalog.stats.archive.toLocaleString('en-GB')} archived builds. each game now has its own address.</p>
      <h2>what changed</h2>
      <p>the old site was one 1,872-line page with a 1.6 mb logo, two analytics scripts and a canvas animation on every frame. this build has one stylesheet inlined, one small script, one local font, and no third-party requests on its own pages.</p>
      <p>you can search the whole catalogue from any page with <kbd class="kbd">ctrl</kbd> <kbd class="kbd">k</kbd>. every game has a page, so a link, a reload and a browser back button all work.</p>
      <h2>the games</h2>
      <p>games are third-party builds. they are not owned by marko vityk and they keep their original licences. the folder <code>g/README.md</code> says this too. nothing under <code>g/</code>, <code>n/</code> or <code>reactive/</code> was rewritten.</p>
      <h2>the code</h2>
      <p>site code and design: all rights reserved, marko vityk. the typeface is figtree, under the sil open font licence; its licence file sits next to the font in <code>src/assets/</code>.</p>
      <h2>contact</h2>
      <p><a class="text-link" href="mailto:contactosmium@duck.com">contactosmium@duck.com</a></p>
    </div>
    <div class="stack">
      <div class="stats">
        <div class="stat"><strong>${catalog.stats.total.toLocaleString('en-GB')}</strong><span>games</span></div>
        <div class="stat"><strong>${catalog.stats.withArt}</strong><span>with artwork</span></div>
        <div class="stat"><strong>1</strong><span>font</span></div>
      </div>
      <div class="rows">
        <a class="row" href="/games"><span class="row-body"><span class="row-title">the catalogue</span><span class="row-sub">search and filter every game</span></span><span class="row-action">${icon('arrow')}</span></a>
        <a class="row" href="/privacy"><span class="row-body"><span class="row-title">privacy and terms</span><span class="row-sub">what is stored, and where</span></span><span class="row-action">${icon('arrow')}</span></a>
        <a class="row" href="/settings"><span class="row-body"><span class="row-title">settings</span><span class="row-sub">theme, text size, data</span></span><span class="row-action">${icon('arrow')}</span></a>
      </div>
    </div>
  </div>`;
  return layout({ title: 'about', path: '/about', body, stats: catalog.stats });
}

export function notFound(catalog) {
  const body = `
  <div class="page-head">
    <p class="eyebrow">404</p>
    <h1 class="title">that page is not here.</h1>
    <p class="lede">the address may be old, or a game may have been removed. the catalogue is one search away.</p>
  </div>
  <div class="empty">
    <h3>nothing at this address.</h3>
    <p>check the spelling, or start from the catalogue. every game has its own page now, so an old link to a tab will not work.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <a class="btn" href="/">go home</a>
      <a class="btn" href="/games">open the catalogue</a>
    </div>
  </div>`;
  return layout({ title: 'not found', path: '/', body, stats: catalog.stats });
}
