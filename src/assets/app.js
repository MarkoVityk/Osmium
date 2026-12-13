/* Osmium client: settings, quick search, shortcuts, recents, player states.
   One file, no dependencies, no work on every frame. */
(function () {
  'use strict';

  var SETTINGS_KEY = 'osmium.settings';
  var RECENT_KEY = 'osmium.recent';
  var FAV_KEY = 'osmium.favourites';
  var DEFAULTS = { theme: 'system', text: 'default', density: 'comfortable', motion: 'full', external: 'frame', history: true };
  var LIMIT = 8;

  function read(name, fallback) {
    try {
      var raw = localStorage.getItem(name);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }
  function write(name, value) {
    try { localStorage.setItem(name, JSON.stringify(value)); } catch (error) { /* storage off */ }
  }
  function el(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function list(key) {
    var value = read(key, []);
    return Array.isArray(value) ? value.filter(function (item) { return item && item.id; }) : [];
  }

  var savedSettings = read(SETTINGS_KEY, {});
  var state = Object.assign({}, DEFAULTS, savedSettings && typeof savedSettings === 'object' ? savedSettings : {});

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(message) {
    var node = el('toast');
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.hidden = true; }, 2600);
  }

  /* ---------- theme and settings ---------- */
  var media = window.matchMedia('(prefers-color-scheme: dark)');
  function resolvedTheme() {
    return state.theme === 'light' || state.theme === 'dark' ? state.theme : (media.matches ? 'dark' : 'light');
  }

  // The stylesheet is owned elsewhere, so the reduced-motion switch carries
  // its own rule. It is inserted once and costs nothing after that.
  var motionStyle = null;
  function ensureMotionRule() {
    if (motionStyle) return;
    motionStyle = document.createElement('style');
    motionStyle.textContent = 'html[data-motion="reduced"] *,html[data-motion="reduced"] *::before,html[data-motion="reduced"] *::after{animation-duration:1ms!important;animation-iteration-count:1!important;transition-duration:1ms!important;scroll-behavior:auto!important}';
    document.head.appendChild(motionStyle);
  }

  var THEME_MOON = '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/></svg>';
  var THEME_SUN = '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/></svg>';

  function apply() {
    var root = document.documentElement;
    root.dataset.theme = resolvedTheme();
    root.dataset.text = state.text || 'default';
    root.dataset.density = state.density || 'comfortable';
    if (state.motion === 'reduced') {
      ensureMotionRule();
      root.dataset.motion = 'reduced';
    } else {
      delete root.dataset.motion;
    }
    var toggle = el('theme-toggle');
    if (toggle) {
      var dark = resolvedTheme() === 'dark';
      toggle.title = dark ? 'switch to light' : 'switch to dark';
      toggle.setAttribute('aria-label', toggle.title);
      toggle.innerHTML = dark ? THEME_SUN : THEME_MOON;
    }
    document.querySelectorAll('.seg[data-setting]').forEach(function (group) {
      var name = group.getAttribute('data-setting');
      var value = name === 'history' ? (state.history ? 'on' : 'off') : state[name];
      group.querySelectorAll('button').forEach(function (button) {
        button.setAttribute('aria-pressed', button.dataset.value === value ? 'true' : 'false');
      });
    });
    var recentSection = el('recent-section');
    if (recentSection && !state.history) recentSection.hidden = true;
    if (recentSection && state.history && list(RECENT_KEY).length) recentSection.hidden = false;
  }

  function save() {
    write(SETTINGS_KEY, state);
    apply();
  }

  media.addEventListener('change', function () {
    if (state.theme === 'system') apply();
  });

  document.addEventListener('click', function (event) {
    var segment = event.target.closest('.seg[data-setting] button');
    if (segment) {
      var name = segment.closest('.seg').getAttribute('data-setting');
      if (name === 'history') {
        state.history = segment.dataset.value === 'on';
        save();
        toast('recent games: ' + (state.history ? 'on' : 'off'));
        return;
      }
      state[name] = segment.dataset.value;
      save();
      toast(name + ': ' + segment.dataset.value);
      return;
    }
    if (event.target.closest('#theme-toggle')) {
      state.theme = resolvedTheme() === 'dark' ? 'light' : 'dark';
      save();
      toast('theme: ' + state.theme);
      return;
    }
    if (event.target.closest('#clear-data')) {
      write(RECENT_KEY, []);
      write(FAV_KEY, []);
      renderLists();
      updateDataCount();
      syncFavouriteButton();
      toast('recent games and favourites cleared');
      return;
    }
    var remove = event.target.closest('[data-unfavourite]');
    if (remove) {
      var id = remove.getAttribute('data-unfavourite');
      write(FAV_KEY, list(FAV_KEY).filter(function (item) { return item.id !== id; }));
      renderLists();
      updateDataCount();
      syncFavouriteButton();
      toast('removed from favourites');
      return;
    }
    var appLink = event.target.closest('a.row[data-external-url]');
    if (appLink && state.external === 'tab') {
      event.preventDefault();
      window.open(appLink.getAttribute('data-external-url'), '_blank', 'noopener');
    }
  });

  /* ---------- recents and favourites ---------- */
  function remember(game) {
    if (!state.history || !game || !game.id) return;
    var items = list(RECENT_KEY).filter(function (item) { return item.id !== game.id; });
    items.unshift(game);
    write(RECENT_KEY, items.slice(0, LIMIT));
  }

  function rowFor(item, isFavourite) {
    var media = item.thumb
      ? '<img src="' + esc(item.thumb) + '" alt="" width="38" height="38" loading="lazy" decoding="async">'
      : '<span aria-hidden="true">' + esc((item.name || '?').slice(0, 1).toLowerCase()) + '</span>';
    var action = isFavourite
      ? '<button class="btn btn-quiet" type="button" data-unfavourite="' + esc(item.id) + '">remove</button>'
      : '<span class="row-action">play <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>';
    return '<div class="row"><a class="row-media" href="/play/' + esc(item.id) + '" tabindex="-1" aria-hidden="true">' + media + '</a>' +
      '<a class="row-body" href="/play/' + esc(item.id) + '"><span class="row-title">' + esc(item.name) + '</span>' +
      '<span class="row-sub">' + (isFavourite ? 'favourite' : 'recent') + '</span></a>' + action + '</div>';
  }

  function renderLists() {
    var recent = list(RECENT_KEY);
    var favourites = list(FAV_KEY);
    var recentSection = el('recent-section');
    var favSection = el('favourites-section');
    if (recentSection) {
      el('recent-rows').innerHTML = recent.map(function (item) { return rowFor(item, false); }).join('');
      el('recent-count').textContent = recent.length + ' saved';
      recentSection.hidden = !state.history || recent.length === 0;
    }
    if (favSection) {
      el('favourite-rows').innerHTML = favourites.map(function (item) { return rowFor(item, true); }).join('');
      el('favourites-count').textContent = favourites.length + ' starred';
      favSection.hidden = favourites.length === 0;
    }
    updateDataCount();
  }

  function updateDataCount() {
    var node = el('data-count');
    if (!node) return;
    var total = list(RECENT_KEY).length + list(FAV_KEY).length;
    node.textContent = total ? total + ' items saved' : 'nothing saved yet';
  }

  /* ---------- quick search ---------- */
  var index = null;
  var indexPromise = null;
  var paletteResults = [];
  var paletteCursor = 0;
  var dialog = el('palette');
  var paletteInput = el('palette-input');
  var paletteList = el('palette-list');

  function loadIndex() {
    if (index) return Promise.resolve(index);
    if (!indexPromise) {
      indexPromise = fetch('/search.json', { credentials: 'same-origin' })
        .then(function (response) {
          if (!response.ok) throw new Error('search index ' + response.status);
          return response.json();
        })
        .then(function (rows) {
          index = Array.isArray(rows) ? rows : [];
          return index;
        })
        .catch(function (error) {
          indexPromise = null;
          throw error;
        });
    }
    return indexPromise;
  }

  function toGame(row) {
    return { name: row[0], id: row[1], thumb: row[2], archive: row[3] === 1 };
  }

  function search(term, limit) {
    if (!index) return [];
    var q = term.trim().toLowerCase();
    if (!q) return index.slice(0, limit).map(toGame);
    var scored = [];
    for (var i = 0; i < index.length; i += 1) {
      var name = index[i][0].toLowerCase();
      var score = -1;
      if (name === q) score = 0;
      else if (name.indexOf(q) === 0) score = 1;
      else if (name.split(/[^a-z0-9]+/).some(function (word) { return word.indexOf(q) === 0; })) score = 2;
      else if (name.indexOf(q) !== -1) score = 3;
      if (score !== -1) scored.push([score, name.length, index[i]]);
    }
    scored.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return scored.slice(0, limit).map(function (row) { return toGame(row[2]); });
  }

  function setPaletteMessage(html) {
    paletteList.innerHTML = '<div class="empty" style="margin:8px"><p>' + html + '</p></div>';
  }

  function openPalette(prefill) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    if (typeof prefill === 'string') paletteInput.value = prefill;
    paletteInput.focus();
    paletteInput.select();
    if (!index) setPaletteMessage('loading the catalogue…');
    loadIndex()
      .then(function () { renderPalette(); })
      .catch(function () {
        setPaletteMessage('the catalogue could not load. <button class="btn" type="button" id="palette-retry">try again</button> <a class="text-link" href="/games">open the games page</a>');
      });
  }

  function closePalette() {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  function renderPalette() {
    if (!index) return;
    paletteResults = search(paletteInput.value || '', 8);
    paletteCursor = 0;
    paletteInput.removeAttribute('aria-activedescendant');
    if (!paletteResults.length) {
      setPaletteMessage('no game matches “' + esc(paletteInput.value.trim()) + '”. try a shorter word.');
      return;
    }
    paletteList.innerHTML = paletteResults.map(function (game, i) {
      return '<a class="palette-item" role="option" id="palette-result-' + i + '" href="/play/' + esc(game.id) + '" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' +
        '<span class="row-media">' + (game.thumb ? '<img src="' + esc(game.thumb) + '" alt="" width="26" height="26">' : esc(game.name.slice(0, 1).toLowerCase())) + '</span>' +
        '<span>' + esc(game.name) + '</span><span class="hint">' + (game.archive ? 'new' : 'game') + '</span></a>';
    }).join('');
    paletteInput.setAttribute('aria-activedescendant', 'palette-result-0');
  }

  function movePalette(delta) {
    if (!paletteResults.length) return;
    paletteCursor = (paletteCursor + delta + paletteResults.length) % paletteResults.length;
    paletteList.querySelectorAll('.palette-item').forEach(function (item, i) {
      item.setAttribute('aria-selected', i === paletteCursor ? 'true' : 'false');
      if (i === paletteCursor) item.scrollIntoView({ block: 'nearest' });
    });
    paletteInput.setAttribute('aria-activedescendant', 'palette-result-' + paletteCursor);
  }

  if (dialog) {
    var opener = el('palette-open');
    if (opener) opener.addEventListener('click', function () { openPalette(); });
    var closer = el('palette-close');
    if (closer) closer.addEventListener('click', closePalette);
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); closePalette(); });
    dialog.addEventListener('click', function (event) { if (event.target === dialog) closePalette(); });
    paletteList.addEventListener('click', function (event) {
      if (event.target.closest('#palette-retry')) openPalette(paletteInput.value || '');
    });
    paletteInput.addEventListener('input', renderPalette);
    paletteInput.addEventListener('keydown', function (event) {
      if (event.isComposing) return;
      if (event.key === 'Escape') { event.preventDefault(); closePalette(); return; }
      if (event.key === 'ArrowDown') { event.preventDefault(); movePalette(1); }
      if (event.key === 'ArrowUp') { event.preventDefault(); movePalette(-1); }
      if (event.key === 'Enter' && paletteResults[paletteCursor]) {
        event.preventDefault();
        location.href = '/play/' + paletteResults[paletteCursor].id;
      }
    });
  }

  /* ---------- keyboard ---------- */
  function typing(target) {
    if (!target) return false;
    var tag = target.tagName ? target.tagName.toLowerCase() : '';
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
  }

  var chord = '';
  var chordTimer = null;

  function toggleFavourite() {
    var button = el('favourite');
    if (button) button.click();
  }
  function reloadGame() {
    var button = el('player-reload');
    if (button) button.click();
  }
  function fullscreenGame() {
    var button = el('player-fullscreen');
    if (button) button.click();
  }

  document.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openPalette();
      return;
    }
    if (typing(event.target)) {
      if (event.key === 'Escape' && (event.target.id === 'site-search' || event.target.id === 'home-search')) event.target.blur();
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    if (event.key === '/' || event.key === '?') {
      event.preventDefault();
      if (event.key === '?') { location.href = '/settings'; return; }
      var box = el('home-search') || el('site-search');
      if (box) { box.focus(); box.select(); }
      else openPalette();
      return;
    }
    if (event.key === 't') {
      state.theme = resolvedTheme() === 'dark' ? 'light' : 'dark';
      save();
      toast('theme: ' + state.theme);
      return;
    }
    if (chord === 'g') {
      var routes = { h: '/', g: '/games', a: '/apps', s: '/settings', p: '/proxy' };
      var route = routes[event.key.toLowerCase()];
      chord = '';
      if (route) { event.preventDefault(); location.href = route; }
      return;
    }
    if (chord) chord = '';
    if (event.key === 'g') {
      chord = 'g';
      clearTimeout(chordTimer);
      chordTimer = setTimeout(function () { chord = ''; }, 900);
      return;
    }
    if (el('game-frame')) {
      if (event.key === 'f' && !event.shiftKey) { event.preventDefault(); toggleFavourite(); return; }
      if (event.key === 'F' || (event.key === 'f' && event.shiftKey)) { event.preventDefault(); fullscreenGame(); return; }
      if (event.key === 'r') { event.preventDefault(); reloadGame(); return; }
    }
    if (event.key === 'Escape') closePalette();
  });

  /* ---------- player ---------- */
  var syncFavouriteButton = function () {};

  function setupPlayer() {
    var frame = el('game-frame');
    if (!frame) return;
    var loading = el('player-loading');
    var error = el('player-error');
    var source = frame.getAttribute('src');
    var timer = null;
    var ignoreNextLoad = false;

    function showLoading() {
      if (loading) loading.hidden = false;
      if (error) error.hidden = true;
      frame.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(showError, 12000);
    }
    function showError() {
      clearTimeout(timer);
      if (loading) loading.hidden = true;
      if (error) error.hidden = false;
      frame.hidden = true;
    }
    function load(next) {
      showLoading();
      frame.src = next;
    }

    frame.addEventListener('load', function () {
      if (ignoreNextLoad) { ignoreNextLoad = false; return; }
      clearTimeout(timer);
      var broken = false;
      try {
        var doc = frame.contentDocument;
        if (doc && (!doc.URL || doc.URL === 'about:blank' || doc.URL.indexOf('chrome-error') === 0)) broken = true;
      } catch (crossOrigin) {
        broken = false; // a real cross-origin page, not a browser error page
      }
      if (broken) { showError(); return; }
      if (loading) loading.hidden = true;
      if (error) error.hidden = true;
      frame.hidden = false;
    });

    var reload = el('player-reload');
    if (reload) reload.addEventListener('click', function () {
      showLoading();
      frame.src = source + (source.indexOf('?') === -1 ? '?' : '&') + 'reload=' + Date.now();
    });
    var restart = el('player-restart');
    if (restart) restart.addEventListener('click', function () {
      showLoading();
      ignoreNextLoad = true;
      frame.src = 'about:blank';
      setTimeout(function () { frame.src = source; }, 30);
    });
    var retry = el('player-retry');
    if (retry) retry.addEventListener('click', function () { load(source); });
    var full = el('player-fullscreen');
    if (full) full.addEventListener('click', function () {
      var box = frame.closest('.player') || frame.parentElement;
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(function () {});
      } else if (box && box.requestFullscreen) {
        box.requestFullscreen().catch(function () { toast('fullscreen was refused'); });
      }
    });
    document.addEventListener('fullscreenchange', function () {
      if (full) {
        var on = Boolean(document.fullscreenElement);
        full.setAttribute('aria-label', on ? 'leave fullscreen' : 'fullscreen');
        full.title = on ? 'leave fullscreen' : 'fullscreen';
        full.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    });
    // A real load that arrives after the error must win.
    if (loading) timer = setTimeout(showError, 12000);

    var favourite = el('favourite');
    syncFavouriteButton = function () {
      if (!favourite) return;
      var saved = list(FAV_KEY).some(function (item) { return item.id === favourite.dataset.id; });
      favourite.setAttribute('aria-pressed', saved ? 'true' : 'false');
      var label = favourite.querySelector('span');
      if (label) label.textContent = saved ? 'favourited' : 'favourite';
    };
    syncFavouriteButton();

    if (favourite) {
      favourite.addEventListener('click', function () {
        var id = favourite.dataset.id;
        if (!id) return;
        var saved = list(FAV_KEY);
        if (saved.some(function (item) { return item.id === id; })) {
          write(FAV_KEY, saved.filter(function (item) { return item.id !== id; }));
          toast('removed from favourites');
        } else {
          saved.unshift({ id: id, name: favourite.dataset.name || id, thumb: favourite.dataset.thumb || '' });
          write(FAV_KEY, saved.slice(0, 24));
          toast('saved to favourites');
        }
        syncFavouriteButton();
        updateDataCount();
      });
      remember({ id: favourite.dataset.id, name: favourite.dataset.name || favourite.dataset.id, thumb: favourite.dataset.thumb || '' });
    }
  }

  renderLists();
  setupPlayer();
  apply();

  // Load the catalogue on the first sign of use, not on every page load.
  var prefetch = function () {
    loadIndex().catch(function () {});
    document.removeEventListener('pointerdown', prefetch);
    document.removeEventListener('keydown', prefetch);
    document.removeEventListener('focusin', prefetch);
  };
  document.addEventListener('pointerdown', prefetch, { once: true, passive: true });
  document.addEventListener('keydown', prefetch, { once: true });
  document.addEventListener('focusin', prefetch, { once: true });

})();
