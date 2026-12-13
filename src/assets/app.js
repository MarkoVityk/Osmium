/* Osmium client: dock, continuous catalogue, settings, recents, player. No
   dependencies, no per-frame work, one request at a time. */
(function () {
  'use strict';

  var SETTINGS = 'osmium.settings';
  var RECENT = 'osmium.recent';
  var FAV = 'osmium.favourites';
  var state = read(SETTINGS, { theme: 'system', text: 'default', density: 'comfortable', motion: 'full', external: 'frame', history: true });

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

  var toastTimer = null;
  function toast(message) {
    var node = el('toast');
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.hidden = true; }, 2400);
  }

  /* ---------- theme and settings ---------- */
  var media = window.matchMedia('(prefers-color-scheme: dark)');
  function resolvedTheme() {
    return state.theme === 'light' || state.theme === 'dark' ? state.theme : (media.matches ? 'dark' : 'light');
  }
  function apply() {
    var root = document.documentElement;
    root.dataset.theme = resolvedTheme();
    root.dataset.text = state.text || 'default';
    root.dataset.density = state.density || 'comfortable';
    if (state.motion === 'reduced') root.dataset.motion = 'reduced';
    else delete root.dataset.motion;
    document.querySelectorAll('.seg[data-setting]').forEach(function (group) {
      var name = group.getAttribute('data-setting');
      var value = name === 'history' ? (state.history ? 'on' : 'off') : state[name];
      group.querySelectorAll('button').forEach(function (button) {
        button.setAttribute('aria-pressed', button.dataset.value === value ? 'true' : 'false');
      });
    });
    if (el('recent-section') && !state.history) el('recent-section').hidden = true;
    if (el('recent-section') && state.history && list(RECENT).length) el('recent-section').hidden = false;
  }
  function save() { write(SETTINGS, state); apply(); }
  media.addEventListener('change', function () { if (state.theme === 'system') apply(); });

  document.addEventListener('click', function (event) {
    var segment = event.target.closest('.seg[data-setting] button');
    if (segment) {
      var name = segment.closest('.seg').getAttribute('data-setting');
      if (name === 'history') {
        state.history = segment.dataset.value === 'on';
        save();
        renderLists();
        toast('recent games: ' + (state.history ? 'on' : 'off'));
        return;
      }
      state[name] = segment.dataset.value;
      save();
      toast(name + ': ' + segment.dataset.value);
      return;
    }
    if (event.target.closest('#clear-data')) {
      write(RECENT, []);
      write(FAV, []);
      renderLists();
      syncFavourite();
      updateDataCount();
      toast('recent games and favourites cleared');
      return;
    }
    if (event.target.closest('#clear-recent')) {
      write(RECENT, []);
      renderLists();
      updateDataCount();
      toast('recent games cleared');
      return;
    }
    var remove = event.target.closest('[data-unfavourite]');
    if (remove) {
      write(FAV, list(FAV).filter(function (item) { return item.id !== remove.getAttribute('data-unfavourite'); }));
      renderLists();
      syncFavourite();
      updateDataCount();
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
  function list(name) {
    var value = read(name, []);
    return Array.isArray(value) ? value : [];
  }
  function remember(game) {
    if (!state.history || !game || !game.id) return;
    var items = list(RECENT).filter(function (item) { return item.id !== game.id; });
    items.unshift(game);
    write(RECENT, items.slice(0, 8));
  }
  function rowFor(item, favourite) {
    return '<div class="row"><a class="row-body" href="/play/' + esc(item.id) + '">' +
      '<span class="row-title">' + esc(item.name) + '</span>' +
      '<span class="row-sub">' + (favourite ? 'favourite' : 'recent') + '</span></a>' +
      (favourite
        ? '<button class="link-btn" type="button" data-unfavourite="' + esc(item.id) + '">remove</button>'
        : '<span class="row-action">play</span>') +
      '</div>';
  }
  function renderLists() {
    var recent = list(RECENT);
    var favourites = list(FAV);
    var recentSection = el('recent-section');
    var favSection = el('favourites-section');
    if (recentSection) {
      el('recent-rows').innerHTML = recent.map(function (item) { return rowFor(item, false); }).join('');
      el('recent-count').textContent = recent.length ? recent.length + ' saved' : '';
      recentSection.hidden = !state.history || recent.length === 0;
    }
    if (favSection) {
      el('favourite-rows').innerHTML = favourites.map(function (item) { return rowFor(item, true); }).join('');
      el('favourites-count').textContent = favourites.length ? favourites.length + ' starred' : '';
      favSection.hidden = favourites.length === 0;
    }
    updateDataCount();
  }
  function updateDataCount() {
    var node = el('data-count');
    if (node) {
      var total = list(RECENT).length + list(FAV).length;
      node.textContent = total ? total + ' saved' : 'nothing saved';
    }
  }

  /* ---------- sort ---------- */
  var sort = el('catalogue-sort');
  if (sort) {
    sort.addEventListener('change', function () {
      if (sort.form) sort.form.submit();
    });
  }

  /* ---------- quick search ---------- */
  var index = null;
  var indexPromise = null;
  var results = [];
  var cursor = 0;
  var dialog = el('palette');
  var paletteInput = el('palette-input');
  var paletteList = el('palette-list');

  function loadIndex() {
    if (index) return Promise.resolve(index);
    if (!indexPromise) {
      indexPromise = fetch('/search.json', { credentials: 'same-origin' }).then(function (response) {
        if (!response.ok) throw new Error('search ' + response.status);
        return response.json();
      }).then(function (rows) { index = rows; return rows; })
        .catch(function (error) { indexPromise = null; throw error; });
    }
    return indexPromise;
  }
  function find(term, limit) {
    var q = String(term || '').trim().toLowerCase();
    if (!index) return [];
    if (!q) return index.slice(0, limit).map(asGame);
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
    return scored.slice(0, limit).map(function (row) { return asGame(row[2]); });
  }
  function asGame(row) { return { name: row[0], id: row[1], thumb: row[2] }; }

  function message(html) { paletteList.innerHTML = '<p class="t-small muted palette-note">' + html + '</p>'; }
  function openPalette(prefill) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
    if (typeof prefill === 'string') paletteInput.value = prefill;
    paletteInput.focus();
    paletteInput.select();
    message('loading the catalogue…');
    loadIndex().then(renderPalette).catch(function () {
      paletteList.innerHTML = '<div class="palette-note"><p class="t-small muted">the catalogue did not load.</p>' +
        '<p><button class="btn" type="button" id="palette-retry">try again</button> ' +
        '<a class="link" href="/games">games page</a></p></div>';
    });
  }
  function closePalette() {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }
  function renderPalette() {
    if (!index) return;
    results = find(paletteInput.value, 8);
    cursor = 0;
    if (!results.length) { message('no game matches “' + esc(paletteInput.value.trim()) + '”. try a shorter word.'); return; }
    paletteList.innerHTML = results.map(function (game, i) {
      return '<a class="palette-item" id="palette-result-' + i + '" href="/play/' + esc(game.id) + '" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' +
        '<span>' + esc(game.name) + '</span><span class="palette-hint">' + (game.id.indexOf('n-') === 0 ? 'new' : 'game') + '</span></a>';
    }).join('');
    paletteInput.setAttribute('aria-activedescendant', 'palette-result-0');
  }
  function move(delta) {
    if (!results.length) return;
    cursor = (cursor + delta + results.length) % results.length;
    paletteList.querySelectorAll('.palette-item').forEach(function (item, i) {
      item.setAttribute('aria-selected', i === cursor ? 'true' : 'false');
      if (i === cursor) item.scrollIntoView({ block: 'nearest' });
    });
    paletteInput.setAttribute('aria-activedescendant', 'palette-result-' + cursor);
  }
  if (dialog) {
    el('palette-close').addEventListener('click', closePalette);
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); closePalette(); });
    dialog.addEventListener('click', function (event) { if (event.target === dialog) closePalette(); });
    paletteInput.addEventListener('input', renderPalette);
    paletteInput.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); closePalette(); }
      if (event.key === 'ArrowDown') { event.preventDefault(); move(1); }
      if (event.key === 'ArrowUp') { event.preventDefault(); move(-1); }
      if (event.key === 'Enter' && results[cursor]) { event.preventDefault(); location.href = '/play/' + results[cursor].id; }
    });
    paletteList.addEventListener('click', function (event) {
      if (event.target.closest('#palette-retry')) { message('loading…'); loadIndex().then(renderPalette).catch(function () {}); }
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
  document.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openPalette(); return; }
    if (typing(event.target)) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === '/' || (event.key === '?' && event.shiftKey)) {
      var box = el('home-search') || el('catalogue-search');
      if (box) { event.preventDefault(); box.focus(); box.select(); } else { event.preventDefault(); openPalette(); }
      return;
    }
    if (event.key === 't') { state.theme = resolvedTheme() === 'dark' ? 'light' : 'dark'; save(); toast('theme: ' + state.theme); return; }
    if (chord === 'g') {
      var map = { h: '/', g: '/games', a: '/apps', s: '/settings', p: '/proxy' };
      var target = map[event.key.toLowerCase()];
      chord = '';
      clearTimeout(chordTimer);
      if (target) { event.preventDefault(); location.href = target; }
      return;
    }
    if (event.key === 'g') {
      chord = 'g';
      clearTimeout(chordTimer);
      chordTimer = setTimeout(function () { chord = ''; }, 900);
      return;
    }
    if (event.key === 'Escape') closePalette();
  });

  /* ---------- continuous catalogue ---------- */
  var grid = el('catalogue');
  if (grid) setupFeed();

  function setupFeed() {
    var sentinel = el('feed-sentinel');
    var endLine = el('feed-end');
    var errorLine = el('feed-error');
    var loadingLine = el('feed-loading');
    var retry = el('feed-retry');
    var total = Number(grid.dataset.total) || 0;
    var offset = Number(grid.dataset.offset) || 0;
    var query = grid.dataset.query || '';
    var config = { rows: Math.min(8, Math.max(6, Number(grid.dataset.rows) || 6)), reserve: Math.max(1, Number(grid.dataset.reserve) || 1) };
    try { history.scrollRestoration = 'manual'; } catch (error) { /* older browser */ }
    var loading = false;
    var failed = false;
    var done = offset >= total;
    var nearImages = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var img = entry.target;
        if (entry.isIntersecting) {
          if (img.dataset.src && !img.getAttribute('src')) {
            img.src = img.dataset.src;
            img.removeAttribute('data-src');
            img.classList.remove('is-released');
          }
        } else if (img.getAttribute('src') && !img.dataset.src) {
          img.dataset.src = img.getAttribute('src');
          img.removeAttribute('src');
          img.classList.add('is-released');
        }
      });
    }, { rootMargin: '250% 0px' });

    function watch(img) { nearImages.observe(img); }
    grid.querySelectorAll('img').forEach(watch);

    function columns() {
      var value = getComputedStyle(grid).gridTemplateColumns;
      return Math.max(1, value.split(' ').filter(Boolean).length);
    }
    function batchSize() {
      var card = grid.querySelector('.game-card');
      var height = card ? card.getBoundingClientRect().height : 0;
      var gap = parseFloat(getComputedStyle(grid).rowGap) || 12;
      var visible = height ? Math.ceil(window.innerHeight / (height + gap)) : config.rows;
      var rows = Math.min(config.rows + 2, Math.max(config.rows - 2, visible));
      return Math.max(6, columns() * rows);
    }
    function reserve() {
      return (config.reserve * window.innerHeight) + 'px 0px';
    }

    var armed = false;
    var observer = new IntersectionObserver(function (entries) {
      if (!armed) return;
      if (entries.some(function (entry) { return entry.isIntersecting; })) load();
    }, { rootMargin: reserve() });
    // Do not append on first paint: the footer must not move under the reader.
    window.addEventListener('scroll', function () { armed = true; }, { passive: true, once: true });

    // A fast jump (End key, scrollbar drag) can put the sentinel above the
    // viewport before the observer reacts. This keeps the feed loading there.
    var scrollTimer = null;
    function check() {
      if (!armed || !sentinel || loading || done || failed) return;
      var top = sentinel.getBoundingClientRect().top;
      if (top < window.innerHeight * (1 + config.reserve)) load();
    }
    window.addEventListener('scroll', function () {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(check, 120);
    }, { passive: true });

    function showEnd() {
      done = true;
      observer.disconnect();
      if (errorLine) errorLine.hidden = true;
      if (endLine) endLine.hidden = false;
    }
    function showError() {
      loading = false;
      failed = true;
      if (loadingLine) loadingLine.hidden = true;
      if (errorLine) errorLine.hidden = false;
    }
    function load() {
      if (loading || done) return;
      loading = true;
      if (errorLine) errorLine.hidden = true;
      if (loadingLine) loadingLine.hidden = false;
      var limit = batchSize();
      var params = new URLSearchParams(query);
      params.set('offset', String(offset));
      params.set('limit', String(limit));
      fetch('/api/games?' + params.toString(), { credentials: 'same-origin' })
        .then(function (response) {
          if (!response.ok) throw new Error('batch ' + response.status);
          return response.json();
        })
        .then(function (data) {
          var holder = document.createElement('div');
          holder.innerHTML = data.html;
          var added = Array.prototype.slice.call(holder.children);
          var fragment = document.createDocumentFragment();
          added.forEach(function (node) { fragment.appendChild(node); });
          grid.appendChild(fragment);
          added.forEach(function (node) {
            var img = node.querySelector('img');
            if (img) watch(img);
          });
          offset = data.next;
          total = data.total;
          grid.dataset.offset = String(offset);
          loading = false;
          if (loadingLine) loadingLine.hidden = true;
          if (!data.hasMore) showEnd();
          else setTimeout(function () {
            // Fill a short first screen once the reader has scrolled.
            if (armed && !loading && !done && sentinel && sentinel.getBoundingClientRect().top < window.innerHeight) load();
          }, 80);
        })
        .catch(function () { showError(); });
    }

    if (retry) retry.addEventListener('click', function () {
      if (errorLine) errorLine.hidden = true;
      failed = false;
      load();
    });
    if (sentinel) observer.observe(sentinel);

    // Restore how far the reader got, then the position, on back navigation.
    var saved = read('osmium.feed:' + location.pathname + location.search, null);
    function appendHtml(html) {
      var holder = document.createElement('div');
      holder.innerHTML = html;
      var fragment = document.createDocumentFragment();
      Array.prototype.slice.call(holder.children).forEach(function (node) {
        fragment.appendChild(node);
        var img = node.querySelector('img');
        if (img) watch(img);
      });
      grid.appendChild(fragment);
    }
    function restore() {
      if (!saved || !saved.count) return;
      if (saved.count <= offset) { if (saved.y) window.scrollTo(0, saved.y); return; }
      loading = true;
      var params = new URLSearchParams(query);
      params.set('offset', String(offset));
      params.set('limit', String(Math.min(48, saved.count - offset)));
      fetch('/api/games?' + params.toString(), { credentials: 'same-origin' })
        .then(function (response) { return response.ok ? response.json() : Promise.reject(new Error('restore')); })
        .then(function (data) {
          appendHtml(data.html);
          offset = data.next;
          grid.dataset.offset = String(offset);
          loading = false;
          if (!data.hasMore) { showEnd(); if (saved.y) window.scrollTo(0, saved.y); return; }
          // Rebuild the whole saved count, not just one screen, before scrolling.
          if (offset < saved.count) { restore(); return; }
          if (saved.y) requestAnimationFrame(function () { window.scrollTo(0, saved.y); });
        })
        .catch(function () { loading = false; if (saved.y) window.scrollTo(0, saved.y); });
    }
    restore();

    var saveTimer = null;
    function rememberFeed() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        write('osmium.feed:' + location.pathname + location.search, { count: grid.children.length, y: Math.round(window.scrollY) });
      }, 200);
    }
    window.addEventListener('scroll', rememberFeed, { passive: true });
    window.addEventListener('pagehide', function () {
      write('osmium.feed:' + location.pathname + location.search, { count: grid.children.length, y: Math.round(window.scrollY) });
    });
    window.addEventListener('pageshow', function (event) {
      if (!event.persisted) return;
      var last = read('osmium.feed:' + location.pathname + location.search, null);
      if (last && last.count > grid.children.length) restore();
      else if (last && last.y) window.scrollTo(0, last.y);
    });
  }

  /* ---------- player ---------- */
  var syncFavourite = function () {};
  setupPlayer();

  function setupPlayer() {
    var frame = el('game-frame') || el('proxy-frame');
    if (!frame) return;
    var loading = el('player-loading');
    var error = el('player-error');
    var timer = null;
    var source = frame.src;
    // The game frame is same-origin: a real game always exposes a document.
    var sameOrigin = !!el('game-frame');

    function showLoading() {
      clearTimeout(timer);
      if (loading) loading.hidden = false;
      if (error) error.hidden = true;
      frame.hidden = false;
      timer = setTimeout(showError, 12000);
    }
    function showError() {
      clearTimeout(timer);
      if (loading) loading.hidden = true;
      if (error) error.hidden = false;
      frame.hidden = true;
    }
    function load(next) { showLoading(); frame.src = next; }

    frame.addEventListener('load', function () {
      var broken = false;
      try {
        var doc = frame.contentDocument;
        if (doc) {
          var href = doc.URL || '';
          if (!href || href === 'about:blank' || href.indexOf('chrome-error') === 0 || (doc.title || '').toLowerCase().indexOf('not found') !== -1) broken = true;
        } else if (sameOrigin) {
          // A same-origin frame with no document is the browser's error page.
          broken = true;
        }
      } catch (crossOrigin) {
        broken = false; // a real page in another origin
      }
      if (broken) { showError(); return; }
      // The browser's error page can keep the frame's own URL and title, so
      // confirm the build is really there before calling it loaded.
      if (sameOrigin) {
        fetch(frame.getAttribute('src'), { method: 'HEAD', cache: 'no-store' })
          .then(function (response) { if (!response.ok) showError(); })
          .catch(showError);
      }
      clearTimeout(timer);
      if (loading) loading.hidden = true;
      if (error) error.hidden = true;
      frame.hidden = false;
    });
    showLoading();

    var reload = el('player-reload');
    if (reload) reload.addEventListener('click', function () { load(source); });
    var restart = el('player-restart');
    if (restart) restart.addEventListener('click', function () {
      showLoading();
      frame.src = 'about:blank';
      setTimeout(function () { frame.src = source; }, 30);
    });
    var retry = el('player-retry');
    if (retry) retry.addEventListener('click', function () { load(source); });
    var full = el('player-fullscreen');
    if (full) full.addEventListener('click', function () {
      var box = frame.closest('.player');
      if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
      else if (box && box.requestFullscreen) box.requestFullscreen().catch(function () { toast('fullscreen was refused'); });
    });

    var favourite = el('favourite');
    syncFavourite = function () {
      if (!favourite) return;
      var saved = list(FAV).some(function (item) { return item.id === favourite.dataset.id; });
      favourite.setAttribute('aria-pressed', saved ? 'true' : 'false');
      favourite.textContent = saved ? 'favourited' : 'favourite';
    };
    syncFavourite();
    if (favourite) {
      favourite.addEventListener('click', function () {
        var id = favourite.dataset.id;
        var saved = list(FAV);
        if (saved.some(function (item) { return item.id === id; })) {
          write(FAV, saved.filter(function (item) { return item.id !== id; }));
          toast('removed from favourites');
        } else {
          saved.unshift({ id: id, name: favourite.dataset.name || id, thumb: favourite.dataset.thumb || '' });
          write(FAV, saved.slice(0, 8));
          toast('saved to favourites');
        }
        syncFavourite();
        updateDataCount();
      });
      remember({ id: favourite.dataset.id, name: favourite.dataset.name || favourite.dataset.id, thumb: favourite.dataset.thumb || '' });
    }
    document.addEventListener('keydown', function (event) {
      if (typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!favourite) return;
      if (event.key === 'f' && !event.shiftKey) favourite.click();
      if (event.key === 'F' || (event.shiftKey && event.key === 'f')) { if (full) full.click(); }
      if (event.key === 'r' && reload) reload.click();
    });
  }

  renderLists();
  apply();
})();
