/* ReSignal by RemuStudio — snapshot-backed research terminal. No network calls, mock series, or fabricated fields. */
(function () {
  'use strict';

  var DATA = window.RADAR;
  var AUDIT = window.RADAR_AUDIT || null;
  var APP_VERSION = '2.4.1';
  var root = document.getElementById('board');
  if (!DATA || !root) {
    if (root) { root.setAttribute('aria-busy', 'false'); root.textContent = 'ReSignal data is unavailable. Rebuild the dashboard from the sealed snapshot.'; }
    return;
  }

  var STORE = 'token-radar.preferences.v2';
  var defaults = { theme: null, density: 'comfortable', collapsed: false, favoriteTab: 'competition', defaultRoute: 'overview', pageSize: 25, visibleColumns: ['ecosystem', 'tvl', 'growth', 'age', 'implied', 'rank', 'marketcap', 'status'] };
  var prefs;
  try { prefs = Object.assign({}, defaults, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (_) { prefs = Object.assign({}, defaults); }
  if (!prefs.theme) prefs.theme = 'system';
  function effectiveTheme() { return prefs.theme === 'system' ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : prefs.theme; }
  function savePrefs() { try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch (_) {} }
  function getMap(key) { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (_) { return {}; } }
  function putMap(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
  var favoriteIds = getMap('token-radar.favorites.v1');
  var noteMap = getMap('token-radar.notes.v1');
  var competition = new Set(AUDIT && AUDIT.coverage && AUDIT.coverage.watchlist ? AUDIT.coverage.watchlist.protocols.map(function (p) { return p.slug; }) : []);
  var boardRows = DATA.rows.map(function (r) { return Object.assign({}, r, { token_status: 'pre-token' }); });
  var liveRows = DATA.live.map(function (r) { return Object.assign({}, r, { rank: null, age_days: null, implied_value_usd: null, token_status: 'live' }); });
  var allRows = boardRows.concat(liveRows);
  var state = { route: 'overview', q: '', category: 'all', chain: 'all', status: 'all', tvlMin: '', tvlMax: '', age: 'all', growth: 'all', sort: 'implied', dir: -1, view: 'table', ranking: '10', rankMode: 'overall', ecosystem: 'all', compare: [], notice: false, mobileNav: false, page: 1, workspaceQ: '', radarChain: 'all', radarStatus: 'all', chartType: 'bars', showColumns: false };
  var FILTER_STORE = 'token-radar.saved-filters.v1';
  var SEARCH_STORE = 'token-radar.recent-searches.v1';
  function savedFilters() { try { return JSON.parse(localStorage.getItem(FILTER_STORE) || '[]'); } catch (_) { return []; } }
  function recentSearches() { try { return JSON.parse(localStorage.getItem(SEARCH_STORE) || '[]'); } catch (_) { return []; } }
  function captureFilters() { return { category:state.category, chain:state.chain, status:state.status, tvlMin:state.tvlMin, tvlMax:state.tvlMax, age:state.age, growth:state.growth, q:state.q }; }
  function rememberSearch(value) { var q=(value||'').trim(); if(!q)return; var list=recentSearches().filter(function(x){return x.toLowerCase()!==q.toLowerCase();});list.unshift(q);try{localStorage.setItem(SEARCH_STORE,JSON.stringify(list.slice(0,8)));}catch(_){} }
  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var compactUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
  var number = new Intl.NumberFormat('en-US');
  var pct = function (v) { return v === null || v === undefined || !Number.isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(2) + '%'; };
  var money = function (v) { return v === null || v === undefined || !Number.isFinite(v) ? '—' : compactUsd.format(v); };
  var age = function (d) { return d === null || d === undefined ? 'Unknown' : d >= 365 ? (d / 365).toFixed(1) + ' years' : Math.round(d) + ' days'; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };

  function el(tag, attrs) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var val = attrs[key];
      if (key === 'text') node.textContent = val;
      else if (key === 'html') node.innerHTML = val;
      else if (key.slice(0, 2) === 'on') node.addEventListener(key.slice(2), val);
      else if (val !== null && val !== undefined) node.setAttribute(key, val);
    });
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
      else node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }
  function button(label, fn, cls, title) { return el('button', { type: 'button', class: cls || 'button', text: label, title: title || null, onclick: fn }); }
  function panel(title, subtitle, child, cls) {
    return el('section', { class: 'panel ' + (cls || '') }, el('div', { class: 'panel-head' }, el('div', null, el('h2', { text: title }), subtitle ? el('p', { class: 'muted', text: subtitle }) : null)), child);
  }
  function formatDate(date) {
    var parsed = new Date(date + 'T00:00:00Z');
    return Number.isNaN(parsed.getTime()) ? date : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(parsed);
  }
  function routeFromHash() {
    var route = window.location.hash.replace(/^#\/?/, '').split(/[?&]/)[0];
    state.route = route && ROUTES.some(function (r) { return r.id === route; }) ? route : (ROUTES.some(function (r) { return r.id === prefs.defaultRoute; }) ? prefs.defaultRoute : 'overview');
  }
  function navigate(route) {
    state.route = route;
    state.mobileNav = false;
    if (window.location.hash !== '#/' + route) window.location.hash = '/' + route;
    render();
  }

  var ROUTES = [
    { id: 'overview', label: 'Overview', icon: '◫', group: 'Main' },
    { id: 'discovery', label: 'Protocol discovery', icon: '⌕', group: 'Main' },
    { id: 'markets', label: 'Market intelligence', icon: '▥', group: 'Main' },
    { id: 'radar', label: 'Opportunity radar', icon: '⌖', group: 'Main' },
    { id: 'rankings', label: 'Rankings', icon: '↗', group: 'Main' },
    { id: 'watchlist', label: 'My watchlist', icon: '☆', group: 'Research' },
    { id: 'compare', label: 'Protocol comparison', icon: '⇄', group: 'Research' },
    { id: 'dossiers', label: 'Protocol dossiers', icon: '▤', group: 'Research' },
    { id: 'ecosystems', label: 'Ecosystem analytics', icon: '◎', group: 'Research' },
    { id: 'workspace', label: 'Research workspace', icon: '✎', group: 'Research' },
    { id: 'methodology', label: 'Scoring methodology', icon: 'ƒ', group: 'Intelligence' },
    { id: 'audit', label: 'Data audit & sources', icon: '◈', group: 'Intelligence' },
    { id: 'exports', label: 'Export center', icon: '⇩', group: 'Tools' },
    { id: 'settings', label: 'Settings', icon: '⚙', group: 'System' },
    { id: 'about', label: 'About ReSignal', icon: 'ⓘ', group: 'System' },
    { id: 'changelog', label: 'Changelog', icon: '◷', group: 'System' },
    { id: 'help', label: 'Help & feedback', icon: '?', group: 'System' }
  ];
  function routeTitle() { var r = ROUTES.find(function (item) { return item.id === state.route; }); return r ? r.label : 'Overview'; }
  function competitionRow(r) { return competition.has(r.slug); }
  function favoriteRow(r) { return !!favoriteIds[r.slug]; }
  function toggleFavorite(slug) { if (favoriteIds[slug]) delete favoriteIds[slug]; else favoriteIds[slug] = Date.now(); putMap('token-radar.favorites.v1', favoriteIds); render(); }
  function matches(row, opts) {
    opts = opts || {};
    var q = (opts.q === undefined ? state.q : opts.q).trim().toLowerCase();
    if (q && [row.name, row.slug, row.category, (row.chains || []).join(' '), row.token_status].join(' ').toLowerCase().indexOf(q) < 0) return false;
    if (!opts.ignoreFilters) {
      if (state.category !== 'all' && row.category !== state.category) return false;
      if (state.chain !== 'all' && (row.chains || []).indexOf(state.chain) < 0) return false;
      if (state.status !== 'all' && row.token_status !== state.status) return false;
      if (state.tvlMin !== '' && row.tvl_usd < Number(state.tvlMin)) return false;
      if (state.tvlMax !== '' && row.tvl_usd > Number(state.tvlMax)) return false;
      if (state.age !== 'all') {
        if (row.token_status === 'live') return false;
        var d = row.age_days;
        if (state.age === 'unknown' && d !== null) return false;
        if (state.age === '0-90' && !(d !== null && d < 90)) return false;
        if (state.age === '90-365' && !(d !== null && d >= 90 && d < 365)) return false;
        if (state.age === '365-1095' && !(d !== null && d >= 365 && d <= 1095)) return false;
        if (state.age === '1095+' && !(d !== null && d > 1095)) return false;
      }
      if (state.growth !== 'all') {
        if (row.change_7d === null) { if (state.growth !== 'missing') return false; }
        else if (state.growth === 'positive' && row.change_7d <= 0) return false;
        else if (state.growth === 'negative' && row.change_7d >= 0) return false;
        else if (state.growth === 'flat' && row.change_7d !== 0) return false;
        else if (state.growth === 'missing') return false;
      }
    }
    return true;
  }
  function visibleRows(source) {
    var list = (source || allRows).filter(function (r) { return matches(r); });
    var key = state.sort;
    list.sort(function (a, b) {
      if (key === 'implied' && a.token_status !== b.token_status) return a.token_status === 'live' ? 1 : -1;
      if (key === 'implied' && a.token_status === 'live') return (b.mcap_usd || 0) - (a.mcap_usd || 0) || a.slug.localeCompare(b.slug);
      var av = key === 'name' ? a.name.toLowerCase() : key === 'tvl' ? a.tvl_usd : key === 'growth' ? (a.change_7d === null ? -Infinity : a.change_7d) : key === 'age' ? (a.age_days === null ? -Infinity : a.age_days) : (a.implied_value_usd || a.mcap_usd || 0);
      var bv = key === 'name' ? b.name.toLowerCase() : key === 'tvl' ? b.tvl_usd : key === 'growth' ? (b.change_7d === null ? -Infinity : b.change_7d) : key === 'age' ? (b.age_days === null ? -Infinity : b.age_days) : (b.implied_value_usd || b.mcap_usd || 0);
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug.localeCompare(b.slug);
    });
    return list;
  }
  function goExplore(patch) {
    state.category = 'all'; state.chain = 'all'; state.age = 'all'; state.status = 'all'; state.growth = 'all'; state.tvlMin = ''; state.tvlMax = '';
    Object.keys(patch || {}).forEach(function (key) { state[key] = patch[key]; });
    navigate('discovery');
  }
  function externalSearchInput() {
    var input = el('input', { type: 'search', class: 'global-search', placeholder: 'Search protocols, categories, chains…', value: state.q, 'aria-label': 'Search all protocols', autocomplete: 'off' });
    input.addEventListener('input', function () {
      state.q = input.value;
      if (state.route !== 'discovery') { state.route = 'discovery'; window.history.replaceState(null, '', '#/discovery'); }
      render();
      var next = document.querySelector('.global-search');
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') rememberSearch(input.value); if (e.key === 'Escape') { state.q = ''; input.value = ''; render(); } });
    return input;
  }
  function sidebar() {
    var side = el('aside', { class: 'sidebar' + (prefs.collapsed ? ' collapsed' : '') + (state.mobileNav ? ' mobile-open' : ''), 'aria-label': 'Primary navigation' });
    side.appendChild(el('a', { href: '#/overview', class: 'brand', 'aria-label': 'ReSignal by RemuStudio — Overview', onclick: function (e) { e.preventDefault(); navigate('overview'); } }, el('span', { class: 'brand-mark', html: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 29V11h11a7 7 0 0 1 2.7 13.5L30 31h-7l-6-6h-2v6zM15 16v4h5a2 2 0 1 0 0-4z"/><path class="brand-signal" d="M28 12q5 8 0 16"/></svg>' }), el('span', { class: 'brand-copy' }, el('b', { text: 'ReSignal' }), el('small', { text: 'by RemuStudio' }))));
    var groups = Array.from(new Set(ROUTES.map(function (r) { return r.group; })));
    groups.forEach(function (group) {
      var navGroup = el('div', { class: 'nav-group' }, el('p', { class: 'nav-label', text: group }));
      ROUTES.filter(function (r) { return r.group === group; }).forEach(function (r) {
        var b = button('', function () { navigate(r.id); }, 'nav-item' + (state.route === r.id ? ' active' : ''), r.label);
        b.setAttribute('aria-current', state.route === r.id ? 'page' : 'false');
        b.append(el('span', { class: 'nav-icon', text: r.icon }), el('span', { class: 'nav-text', text: r.label }));
        navGroup.appendChild(b);
      });
      side.appendChild(navGroup);
    });
    side.appendChild(el('div', { class: 'sidebar-foot' }, el('span', { class: 'status-dot' }), el('span', { class: 'brand-copy' }, el('b', { text: 'SNAPSHOT MODE' }), el('small', { text: 'Offline · reproducible' }))));
    return side;
  }
  function changeSummary() {
    var highs = AUDIT && AUDIT.momentum_extremes ? AUDIT.momentum_extremes.strongest.slice(0, 2) : [];
    var lows = AUDIT && AUDIT.momentum_extremes ? AUDIT.momentum_extremes.weakest.slice(0, 2) : [];
    var wrap = el('div', { class: 'notice-popover' }, el('b', { text: 'Snapshot activity' }), el('p', { class: 'muted', text: 'One sealed snapshot dated ' + DATA.as_of + '. This view is not a live feed.' }));
    highs.concat(lows).forEach(function (r) { wrap.appendChild(el('div', { class: 'notice-line' }, el('span', { text: r.name }), el('strong', { class: (r.change_7d || 0) >= 0 ? 'positive' : 'negative', text: pct(r.change_7d) }))); });
    return wrap;
  }
  function topbar() {
    var top = el('header', { class: 'topbar' });
    top.append(button('☰', function () { state.mobileNav = !state.mobileNav; render(); }, 'mobile-menu', 'Open navigation'), el('div', { class: 'crumbs' }, el('span', { text: 'Research terminal' }), el('i', { text: '/' }), el('b', { text: routeTitle() })));
    var tools = el('div', { class: 'top-tools' }, externalSearchInput(), el('span', { class: 'freshness' }, el('i'), el('span', { text: 'Snapshot ' + formatDate(DATA.as_of) })));
    var notification = button('◌', function () { state.notice = !state.notice; render(); }, 'icon-button', 'Toggle snapshot activity');
    notification.setAttribute('aria-expanded', state.notice ? 'true' : 'false');
    tools.appendChild(el('div', { class: 'notice-wrap' }, notification, state.notice ? changeSummary() : null));
    tools.appendChild(button(effectiveTheme() === 'dark' ? '☼' : '☾', function () { prefs.theme = effectiveTheme() === 'dark' ? 'light' : 'dark'; savePrefs(); render(); }, 'icon-button', 'Toggle color theme'));
    tools.appendChild(button('⌘K', openPalette, 'palette-trigger', 'Open command palette (Ctrl or Cmd + K)'));
    top.appendChild(tools);
    return top;
  }
  function pageHeading(kicker, title, desc, actions) {
    return el('div', { class: 'page-heading' }, el('div', null, el('p', { class: 'kicker', text: kicker }), el('h1', { text: title }), el('p', { class: 'page-description', text: desc })), actions ? el('div', { class: 'heading-actions' }, actions) : null);
  }
  function metric(label, value, note, icon, tone) {
    return el('article', { class: 'metric-card ' + (tone || ''), title: label + ': ' + note }, el('div', { class: 'metric-top' }, el('span', { class: 'metric-label', text: label }), el('span', { class: 'metric-icon', text: icon || '•' })), el('strong', { class: 'metric-value', text: value }), el('small', { class: 'metric-note', text: note }));
  }
  function table(rows, options) {
    options = options || {};
    var columns = options.live ? [{label:'Protocol',key:'protocol'},{label:'Ecosystem',key:'ecosystem'},{label:'TVL',key:'tvl'},{label:'7D change',key:'growth'},{label:'Market cap',key:'marketcap'},{label:'Status',key:'status'}] : [{label:'Protocol',key:'protocol'},{label:'Ecosystem',key:'ecosystem'},{label:'TVL',key:'tvl'},{label:'7D change',key:'growth'},{label:'Age',key:'age'},{label:'Implied value',key:'implied'},{label:'Rank',key:'rank'}].concat(rows.some(function(r){return r.token_status==='live';})?[{label:'Market cap',key:'marketcap'},{label:'Status',key:'status'}]:[]);
    if (!options.live && options.manageColumns) columns = columns.filter(function (c) { return c.key === 'protocol' || prefs.visibleColumns.indexOf(c.key) >= 0; });
    var head = el('thead', null, el('tr', null,
      options.select ? el('th', { text: 'Compare' }) : null,
      columns.map(function (column) {
        var sortKey = column.key === 'protocol' ? 'name' : column.key === 'marketcap' ? null : column.key;
        var label = column.label;
        return el('th', null, sortKey ? button(label + (state.sort === sortKey ? (state.dir < 0 ? ' ↓' : ' ↑') : ''), function () { if (state.sort === sortKey) state.dir *= -1; else { state.sort = sortKey; state.dir = -1; } state.page = 1; render(); }, 'sort-button') : label);
      }), options.favorites ? el('th', { text: 'Saved' }) : null
    ));
    var body = el('tbody');
    rows.forEach(function (r) {
      var name = el('button', { type: 'button', class: 'protocol-link', text: r.name, onclick: function () { dossier(r.slug); } });
      var identity = el('td', { class: 'protocol-cell' }, el('span', { class: 'rank-index', text: r.rank ? String(r.rank).padStart(3, '0') : 'LIVE' }), name, el('small', { text: (r.category || 'Unclassified') + ' · ' + (r.slug || 'unknown slug') }));
      var isLive=options.live||r.token_status==='live';
      var cells = { protocol: identity, ecosystem: el('td', null, (r.chains || []).slice(0, 2).map(function (c) { return el('span', { class: 'tag', text: c }); })), tvl: el('td', { class: 'numeric', text: money(r.tvl_usd) }), growth: el('td', { class: 'numeric ' + (r.change_7d > 0 ? 'positive' : r.change_7d < 0 ? 'negative' : ''), text: pct(r.change_7d) }), age: el('td', { class: 'numeric', text: isLive?'Not scored':age(r.age_days) }), implied: el('td', { class: 'numeric value-cell', text: isLive?'—':money(r.implied_value_usd) }), rank: el('td', null, el('span', { class: 'rank-pill', text: isLive?'—':'#' + r.rank })), marketcap: el('td', { class: 'numeric', text: money(r.mcap_usd) }), status: el('td', null, isLive?el('span', { class: 'badge live', text: 'Token live' }):el('span',{class:'badge',text:'Tokenless'})) };
      body.appendChild(el('tr', null,
        options.select ? el('td', null, el('input', { type: 'checkbox', 'aria-label': 'Compare ' + r.name, checked: state.compare.indexOf(r.slug) >= 0 ? 'checked' : null, onchange: function () { toggleCompare(r.slug); } })) : null,
        columns.map(function (c) { return cells[c.key]; }),
        options.favorites ? el('td', null, button(favoriteRow(r) ? '★ Saved' : '☆ Save', function () { toggleFavorite(r.slug); }, 'save-button')) : null
      ));
    });
    if (!rows.length) body.appendChild(el('tr', null, el('td', { colspan: 9, class: 'empty-state', text: 'No protocols match these filters. Clear a filter or broaden the search.' })));
    return el('div', { class: 'table-scroll' }, el('table', { class: 'data-table' }, head, body));
  }
  function filtersBar() {
    var categories = Array.from(new Set(allRows.map(function (r) { return r.category || 'Unclassified'; }))).sort();
    var chains = Array.from(new Set(allRows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    function select(label, value, options, key) {
      var s = el('select', { 'aria-label': label, onchange: function () { state[key] = s.value; render(); } });
      options.forEach(function (o) { s.appendChild(el('option', { value: o[0], text: o[1], selected: value === o[0] ? 'selected' : null })); });
      return el('label', { class: 'filter-control' }, el('span', { text: label }), s);
    }
    function range(label, key, placeholder) {
      var inp = el('input', { type: 'number', min: '0', step: 'any', value: state[key], placeholder: placeholder, 'aria-label': label, oninput: function () { state[key] = inp.value; state.page = 1; } });
      inp.addEventListener('change', render);
      return el('label', { class: 'filter-control range-control' }, el('span', { text: label }), inp);
    }
    var categoryOptions = [['all', 'All categories']].concat(categories.map(function (c) { return [c, c]; }));
    var chainOptions = [['all', 'All ecosystems']].concat(chains.map(function (c) { return [c, c]; }));
    var saved=savedFilters();
    var actions=el('div',{class:'filter-saved-actions'},button('Save current filter',function(){nameFilterDialog(function(name){var list=savedFilters();list.unshift({name:name,filters:captureFilters()});try{localStorage.setItem(FILTER_STORE,JSON.stringify(list.slice(0,12)));}catch(_){}render();});},'button button-quiet'));
    saved.forEach(function(item,index){actions.append(button(item.name,function(){Object.assign(state,item.filters);state.page=1;state.route='discovery';window.location.hash='/discovery';render();},'saved-filter-chip','Apply saved filter'),button('×',function(){var list=savedFilters();list.splice(index,1);try{localStorage.setItem(FILTER_STORE,JSON.stringify(list));}catch(_){}render();},'saved-filter-remove','Delete saved filter'));});
    var recent=recentSearches();
    if(recent.length)actions.appendChild(el('span',{class:'recent-label',text:'Recent searches'}));
    recent.slice(0,5).forEach(function(q){actions.appendChild(button(q,function(){state.q=q;state.page=1;state.route='discovery';window.location.hash='/discovery';render();},'saved-filter-chip','Search for '+q));});
    return el('div', { class: 'filter-bar' },
      select('Category', state.category, categoryOptions, 'category'),
      select('Ecosystem', state.chain, chainOptions, 'chain'),
      range('TVL minimum · USD', 'tvlMin', 'No minimum'),
      range('TVL maximum · USD', 'tvlMax', 'No maximum'),
      select('Protocol age', state.age, [['all', 'Any age'], ['0-90', 'Under 90 days'], ['90-365', '90 days–1 year'], ['365-1095', '1–3 years'], ['1095+', 'Over 3 years'], ['unknown', 'Unknown']], 'age'),
      select('7 day performance', state.growth, [['all', 'Any performance'], ['positive', 'Positive'], ['negative', 'Negative'], ['flat', 'Flat'], ['missing', 'Missing field']], 'growth'),
      select('Token status', state.status, [['all', 'All statuses'], ['pre-token', 'Tokenless'], ['live', 'Token live']], 'status'),
      button('Reset filters', function () { state.category = 'all'; state.chain = 'all'; state.tvlMin = ''; state.tvlMax = ''; state.age = 'all'; state.growth = 'all'; state.status = 'all'; state.q = ''; state.page = 1; render(); }, 'text-button'),
      actions
    );
  }
  function nameFilterDialog(onSave) {
    var dialog=el('dialog',{id:'filter-name-dialog',class:'filter-name-dialog','aria-labelledby':'filter-name-title'});
    var input=el('input',{type:'text',class:'command-input',name:'filter-name',maxlength:'48',required:'required',autocomplete:'off','aria-label':'Filter name',placeholder:'For example, high growth on Ethereum'});
    var form=el('form',{class:'filter-name-form'});
    var cancel=button('Cancel',function(){dialog.close();},'button button-quiet');
    var save=el('button',{type:'submit',class:'button button-primary',text:'Save filter'});
    var cleanup=function(){if(dialog.parentNode)dialog.parentNode.removeChild(dialog);};
    form.addEventListener('submit',function(e){e.preventDefault();var name=input.value.trim();if(!name){input.focus();return;}dialog.close();cleanup();onSave(name.slice(0,48));});
    dialog.addEventListener('click',function(e){if(e.target===dialog)dialog.close();});
    dialog.addEventListener('close',cleanup);
    form.append(el('label',{class:'filter-name-label',for:'filter-name-input',text:'Filter name'}),input,el('div',{class:'filter-name-actions'},cancel,save));
    input.id='filter-name-input';
    dialog.append(el('div',{class:'command-heading'},el('strong',{id:'filter-name-title',text:'Save discovery filter'}),el('span',{class:'muted',text:'Stored in this browser'})),form);
    root.appendChild(dialog);dialog.showModal();input.focus();
  }
  function toggleCompare(slug) {
    var at = state.compare.indexOf(slug);
    if (at >= 0) state.compare.splice(at, 1);
    else if (state.compare.length >= 5) { window.alert('Compare up to five protocols at a time.'); return; }
    else state.compare.push(slug);
    render();
  }
  function favoriteButtons(rows) {
    return rows.map(function (r) {
      return el('article', { class: 'protocol-card' },
        el('div', { class: 'protocol-card-top' },
          el('span', { class: 'rank-pill', text: r.rank ? '#' + r.rank : 'LIVE' }),
          button(favoriteRow(r) ? '★' : '☆', function () { toggleFavorite(r.slug); }, 'favorite-toggle', favoriteRow(r) ? 'Remove favorite' : 'Add favorite')),
        el('h3', { text: r.name }),
        el('p', { class: 'muted', text: (r.category || 'Unclassified') + ' · ' + (r.chains || []).join(', ') }),
        el('div', { class: 'card-stats' },
          el('span', null, el('small', { text: 'TVL' }), el('b', { text: money(r.tvl_usd) })),
          el('span', null, el('small', { text: r.token_status === 'live' ? 'Market cap' : 'Implied value' }), el('b', { text: money(r.token_status === 'live' ? r.mcap_usd : r.implied_value_usd) }))),
        el('div', { class: 'protocol-card-actions' },
          button('Open dossier', function () { dossier(r.slug); }, 'button button-quiet'),
          button(state.compare.indexOf(r.slug) >= 0 ? 'Selected' : 'Compare', function () { toggleCompare(r.slug); }, 'button button-quiet')));
    });
  }
  function chart(title, subtitle, data, mode, click) {
    var valid = data.filter(function (d) { return Number.isFinite(d.value) && d.value >= 0; }).slice(0, 8);
    var max = Math.max.apply(null, valid.map(function (d) { return d.value; }).concat([1]));
    var rows = valid.map(function (d) {
      var bar = el('span', { class: 'bar-track' }, el('i', { style: 'width:' + Math.max(1, d.value / max * 100) + '%' }));
      var row = prefs.chartType === 'table'
        ? el('div', { class: 'chart-row chart-row-table' }, click ? button(d.label, function () { click(d); }, 'chart-label') : el('span', { class: 'chart-label', text: d.label }), el('b', { class: 'chart-value', text: (d.count === undefined ? '' : number.format(d.count) + ' · ') + (mode === 'money' ? money(d.value) : number.format(d.value)) }))
        : el('div', { class: 'chart-row' }, click ? button(d.label, function () { click(d); }, 'chart-label') : el('span', { class: 'chart-label', text: d.label }), bar, el('b', { class: 'chart-value', text: mode === 'money' ? money(d.value) : number.format(d.value) }));
      row.title = d.label + ': ' + (mode === 'money' ? money(d.value) : d.value);
      return row;
    });
    if (!rows.length) rows.push(el('p', { class: 'empty-state', text: 'No distribution data is available.' }));
    return panel(title, subtitle, el('div', { class: 'chart-list' }, rows), 'chart-panel');
  }
  function categoryData() {
    var m = {};
    boardRows.forEach(function (r) { var k = r.category || 'Unclassified'; m[k] = (m[k] || 0) + r.implied_value_usd; });
    return Object.keys(m).map(function (k) { return { label: k, value: m[k], category: k }; }).sort(function (a, b) { return b.value - a.value; });
  }
  function chainData() {
    var m = {};
    boardRows.forEach(function (r) { (r.chains || []).forEach(function (c) { if (!m[c]) m[c] = { label: c, value: 0, chain: c, count: 0 }; m[c].value += r.tvl_usd; m[c].count++; }); });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.value - a.value; });
  }
  function distributionData(key) {
    var items = AUDIT && AUDIT.distributions && AUDIT.distributions[key];
    if (items) return items.map(function (x) { return { label: x.label, value: x.count, count: x.count, band: x.label }; });
    return [];
  }
  function overview() {
    var meanTVL = boardRows.reduce(function (s, r) { return s + r.tvl_usd; }, 0) / Math.max(1, boardRows.length);
    var totalTVL = boardRows.reduce(function (s, r) { return s + r.tvl_usd; }, 0);
    var recent = AUDIT && AUDIT.momentum_extremes ? AUDIT.momentum_extremes.strongest.slice(0, 2).concat(AUDIT.momentum_extremes.weakest.slice(0, 2)) : [];
    var header = pageHeading('RESIGNAL BY REMUSTUDIO · ' + DATA.as_of, 'Discover. Analyze. Anticipate.', 'Blockchain Protocol Intelligence & Research Platform. Research tokenless protocols using one transparent snapshot, compare opportunities, and decide what merits deeper diligence.', button('Explore protocols', function () { navigate('discovery'); }, 'button button-primary'));
    var metrics = el('div', { class: 'metrics-grid' }, metric('Protocols analyzed', number.format(AUDIT ? AUDIT.coverage.snapshot_protocols : allRows.length), 'Protocols in the source snapshot', '◈'), metric('Tokenless ranked', number.format(DATA.rows.length), 'Includes all ' + number.format(DATA.watchlist_size) + ' competition watchlist entries', '↗', 'green'), metric('Tokenized shown apart', number.format(DATA.live.length), 'Live token set stays outside model ranks', '◉', 'cyan'), metric('Watchlist coverage', AUDIT ? AUDIT.coverage.watchlist.present + ' / ' + AUDIT.coverage.watchlist.total : DATA.watchlist_size + ' / ' + DATA.watchlist_size, AUDIT ? AUDIT.coverage.watchlist.coverage_pct + '% of required entries found' : 'Competition list', '☆'));
    var totals = el('div', { class: 'metrics-grid metrics-subgrid' }, metric('Aggregate TVL · tokenless', money(totalTVL), 'Across scored rows in the sealed snapshot', 'Σ'), metric('Average TVL · tokenless', money(meanTVL), 'Arithmetic mean; snapshot values only', 'μ'), metric('Most modeled value', boardRows[0] ? boardRows[0].name + ' · ' + money(boardRows[0].implied_value_usd) : '—', 'Prioritization heuristic, not market cap', '⌁'), metric('7 day positive moves', number.format(boardRows.filter(function (r) { return r.change_7d > 0; }).length), 'Observed change field in this snapshot', '↗', 'green'));
    var opportunities = panel('Highest-ranked opportunities', 'Click any protocol to inspect its snapshot fields and scoring breakdown.', table(boardRows.slice(0, 6)), 'table-panel');
    var charts = el('div', { class: 'two-column' }, chart('Value by category', 'Aggregate modeled value across tokenless protocols.', categoryData(), 'money', function (d) { goExplore({ category: d.category }); }), chart('TVL by ecosystem', 'A protocol can appear under more than one ecosystem.', chainData(), 'money', function (d) { goExplore({ chain: d.chain }); }));
    var activity = panel('Snapshot activity', 'Observed 7 day TVL change; there is no historical time series in this dataset.', null, 'activity-panel');
    var activityRows = el('div', { class: 'activity-list' });
    recent.forEach(function (r) { activityRows.appendChild(el('div', { class: 'activity-row' }, el('span', null, el('b', { text: r.name }), el('small', { text: 'Change recorded in snapshot' })), el('strong', { class: r.change_7d >= 0 ? 'positive' : 'negative', text: pct(r.change_7d) }))); });
    activity.appendChild(activityRows);
    var favorites = allRows.filter(favoriteRow);
    var favoriteUps = favorites.filter(function (r) { return r.change_7d > 0; }).length;
    var concentration = AUDIT ? AUDIT.concentration.top_ten_value_share_pct : 0;
    var summaryText = favorites.length
      ? 'Your local watchlist has ' + favorites.length + ' protocols; ' + favoriteUps + ' have a positive 7 day change in this snapshot. The top ten tokenless scores represent ' + concentration + '% of aggregate modeled value. Treat that concentration as a research cue, not a forecast.'
      : 'Save protocols from discovery to personalize this readout. In the current snapshot, the top ten tokenless scores represent ' + concentration + '% of aggregate modeled value, and ' + boardRows.filter(function (r) { return r.change_7d > 0; }).length + ' ranked protocols show a positive 7 day change. These are snapshot facts, not forecasts.';
    var summary = panel('Research summary', 'Generated only from this snapshot and favorites stored on this device.', el('p', { class: 'summary-copy', text: summaryText }), 'summary-panel');
    var recentFavorites=favorites.slice().sort(function(a,b){return Number(favoriteIds[b.slug]||0)-Number(favoriteIds[a.slug]||0);}).slice(0,5);
    var recentPanel=panel('Recently saved protocols','Your latest local favorites; this list is private to this browser.',recentFavorites.length?el('div',{class:'recent-saved-list'},recentFavorites.map(function(r){return el('div',{class:'notice-line'},button(r.name,function(){dossier(r.slug);},'protocol-link'),el('span',{class:'muted',text:money(r.token_status==='live'?r.mcap_usd:r.implied_value_usd)}));})):el('div',{class:'empty-panel'},el('p',{class:'muted',text:'Save a protocol from Discovery or a dossier to build your personal research list.'}),button('Open discovery',function(){navigate('discovery');},'button button-quiet')),'recent-saved-panel');
    return el('div', { class: 'page' }, header, metrics, totals, summary, charts, el('div', { class: 'two-column overview-bottom' }, opportunities, activity),recentPanel);
  }
  function discovery() {
    var rows = visibleRows();
    var pageSize = Number(prefs.pageSize) || 25;
    var pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
    state.page = Math.min(state.page, pageCount);
    var pageRows = rows.slice((state.page - 1) * pageSize, state.page * pageSize);
    var viewToggle = el('div', { class: 'segmented' }, button('Table', function () { state.view = 'table'; render(); }, state.view === 'table' ? 'selected' : ''), button('Cards', function () { state.view = 'cards'; render(); }, state.view === 'cards' ? 'selected' : ''));
    var count = el('span', { class: 'result-count', text: number.format(rows.length) + ' protocols · page ' + state.page + ' of ' + pageCount });
    var heading = pageHeading('EXPLORE THE SNAPSHOT', 'Protocol discovery', 'Search and filter the full tokenless board and separate live-token set. Implied-value ranks remain tokenless-only; live tokens follow in market-cap order. Values are from ' + DATA.as_of + '.', button('Compare selected · ' + state.compare.length, function () { navigate('compare'); }, 'button button-quiet'));
    var sizeSelect = el('select', { 'aria-label':'Rows per page', onchange:function(){prefs.pageSize=Number(sizeSelect.value);state.page=1;savePrefs();render();} });
    [10,25,50,100].forEach(function(n){sizeSelect.appendChild(el('option',{value:n,text:n+' / page',selected:pageSize===n?'selected':null}));});
    var columnButton = button(state.showColumns ? 'Hide columns' : 'Columns', function(){state.showColumns=!state.showColumns;render();}, 'button button-quiet');
    var columnKeys = [{key:'ecosystem',label:'Ecosystem'},{key:'tvl',label:'TVL'},{key:'growth',label:'7 day change'},{key:'age',label:'Age'},{key:'implied',label:'Implied value'},{key:'rank',label:'Rank'},{key:'marketcap',label:'Market cap'},{key:'status',label:'Token status'}];
    var columnPanel = state.showColumns ? el('div',{class:'column-picker'},columnKeys.map(function(c){return el('label',null,el('input',{type:'checkbox',checked:prefs.visibleColumns.indexOf(c.key)>=0?'checked':null,onchange:function(){var i=prefs.visibleColumns.indexOf(c.key);if(i>=0)prefs.visibleColumns.splice(i,1);else prefs.visibleColumns.push(c.key);savePrefs();render();}}),el('span',{text:c.label}));})) : null;
    var pager = el('div',{class:'pagination'},button('← Previous',function(){state.page=Math.max(1,state.page-1);render();},'button button-quiet'),el('span',{class:'result-count',text:'Showing '+number.format(rows.length?((state.page-1)*pageSize+1):0)+'–'+number.format(Math.min(state.page*pageSize,rows.length))+' of '+number.format(rows.length)}),button('Next →',function(){state.page=Math.min(pageCount,state.page+1);render();},'button button-quiet'));
    var content = state.view === 'table' ? table(pageRows, { select: true, favorites: true, manageColumns:true }) : el('div', { class: 'card-grid' }, favoriteButtons(pageRows));
    var viewPanel = panel('All protocols', 'Select up to five to compare. Save favorites to your private local watchlist.', el('div', null, el('div', { class: 'table-toolbar' }, count, el('div',{class:'toolbar-actions'},sizeSelect,columnButton,viewToggle)),columnPanel, content,pager), 'table-panel');
    return el('div', { class: 'page' }, heading, filtersBar(), viewPanel);
  }
  function opportunityRadar() {
    var chainOptions=Array.from(new Set(allRows.reduce(function(a,r){return a.concat(r.chains||[]);},[]))).sort();
    var chain=el('select',{'aria-label':'Radar ecosystem',onchange:function(){state.radarChain=chain.value;render();}});
    [['all','All ecosystems']].concat(chainOptions.map(function(c){return[c,c];})).forEach(function(o){chain.appendChild(el('option',{value:o[0],text:o[1],selected:state.radarChain===o[0]?'selected':null}));});
    var token=el('select',{'aria-label':'Radar token status',onchange:function(){state.radarStatus=token.value;render();}});
    [['all','All token statuses'],['pre-token','Tokenless'],['live','Token live']].forEach(function(o){token.appendChild(el('option',{value:o[0],text:o[1],selected:state.radarStatus===o[0]?'selected':null}));});
    var rows=allRows.filter(function(r){return (state.radarChain==='all'||(r.chains||[]).indexOf(state.radarChain)>=0)&&(state.radarStatus==='all'||r.token_status===state.radarStatus)&&matches(r,{ignoreFilters:true});});
    var NS='http://www.w3.org/2000/svg', svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 960 420');svg.setAttribute('role','img');svg.setAttribute('aria-label','Snapshot TVL versus seven-day change scatter plot. Circle size represents TVL; color represents protocol age.');svg.setAttribute('class','radar-plot');
    function svgNode(name,attrs){var n=document.createElementNS(NS,name);Object.keys(attrs||{}).forEach(function(k){n.setAttribute(k,attrs[k]);});return n;}
    var left=78,right=930,top=28,bottom=356,xMin=Math.log10(1e6),xMax=Math.log10(Math.max(1e7,Math.max.apply(null,rows.map(function(r){return r.tvl_usd;}).concat([1e7]))));
    [-60,0,60,120].forEach(function(g){var y=bottom-(g+60)/180*(bottom-top);svg.appendChild(svgNode('line',{x1:left,y1:y,x2:right,y2:y,class:'radar-gridline'}));var label=svgNode('text',{x:left-10,y:y+4,'text-anchor':'end',class:'radar-axis-label'});label.textContent=g+'%';svg.appendChild(label);});
    [1e6,1e7,1e8,1e9,1e10].forEach(function(v){if(v<Math.pow(10,xMin)||v>Math.pow(10,xMax))return;var x=left+(Math.log10(v)-xMin)/(xMax-xMin)*(right-left);svg.appendChild(svgNode('line',{x1:x,y1:top,x2:x,y2:bottom,class:'radar-gridline'}));var t=svgNode('text',{x:x,y:bottom+24,'text-anchor':'middle',class:'radar-axis-label'});t.textContent=money(v);svg.appendChild(t);});
    rows.forEach(function(r){var g=r.change_7d===null?0:Math.max(-60,Math.min(120,r.change_7d));var x=left+(Math.log10(Math.max(1,r.tvl_usd))-xMin)/(xMax-xMin)*(right-left);var y=bottom-(g+60)/180*(bottom-top);var rad=4+Math.min(11,Math.sqrt(Math.max(0,r.tvl_usd)/1e8));var ageBand=r.age_days===null?'unknown':r.age_days<180?'early':r.age_days<730?'developing':'mature';var c=svgNode('circle',{cx:x,cy:y,r:rad,class:'radar-point '+ageBand+(r.token_status==='live'?' live-point':''),tabindex:'0',role:'button','aria-label':r.name+', TVL '+money(r.tvl_usd)+', seven-day change '+pct(r.change_7d)+', age '+age(r.age_days)});var title=svgNode('title',{});title.textContent=r.name+' · TVL '+money(r.tvl_usd)+' · 7d '+pct(r.change_7d)+' · '+age(r.age_days)+' · '+(r.token_status==='live'?'Live token':'Tokenless');c.appendChild(title);c.addEventListener('click',function(){dossier(r.slug);});c.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();dossier(r.slug);}});svg.appendChild(c);});
    var yLabel=svgNode('text',{x:18,y:194,transform:'rotate(-90 18 194)',class:'radar-axis-title'});yLabel.textContent='7-DAY CHANGE (SNAPSHOT)';svg.appendChild(yLabel);var xLabel=svgNode('text',{x:504,y:404,'text-anchor':'middle',class:'radar-axis-title'});xLabel.textContent='TVL · LOG SCALE';svg.appendChild(xLabel);
    var legend=el('div',{class:'radar-legend'},[['early','Under 180 days'],['developing','180–729 days'],['mature','730+ days'],['unknown','Age unavailable'],['live-point','Live token · outlined']].map(function(i){return el('span',null,el('i',{class:'legend-dot '+i[0]}),el('span',{text:i[1]}));}));
    return el('div',{class:'page'},pageHeading('CROSS-SECTIONAL OPPORTUNITY MAP','Opportunity radar','Each point is a protocol in the '+DATA.as_of+' snapshot. TVL uses a logarithmic axis; seven-day change is positioned within the scoring clamp. Select a point to open its dossier.',el('div',{class:'inline-controls radar-controls'},chain,token)),panel('TVL versus seven-day change',number.format(rows.length)+' protocols · circle area scales with TVL · age bands use snapshot listing dates.',el('div',{class:'radar-wrap'},svg,legend),'radar-panel'),el('div',{class:'info-banner'},el('b',{text:'Research visualization'}),el('span',{text:'Position does not imply an airdrop, token launch, security assessment, or future investment return. Missing change values sit on the zero line and are identified as unavailable in their tooltips.'})));
  }
  function workspace() {
    var tagMap=getMap('token-radar.tags.v1'), times=getMap('token-radar.note-times.v1');
    var entries=Object.keys(noteMap).filter(function(slug){return String(noteMap[slug]||'').trim()||String(tagMap[slug]||'').trim();}).map(function(slug){return{slug:slug,row:allRows.find(function(r){return r.slug===slug;}),text:noteMap[slug]||'',tags:tagMap[slug]||'',updated:times[slug]||''};}).filter(function(n){return n.row;});
    var total=entries.length,q=state.workspaceQ.trim().toLowerCase();
    if(q)entries=entries.filter(function(n){return[n.row.name,n.row.category,n.text,n.tags].join(' ').toLowerCase().indexOf(q)>=0;});
    entries.sort(function(a,b){return(b.updated||'').localeCompare(a.updated||'');});
    var search=el('input',{type:'search',class:'workspace-search',value:state.workspaceQ,placeholder:'Search notes, protocols, tags…','aria-label':'Search research workspace',oninput:function(){state.workspaceQ=search.value;render();var next=document.querySelector('.workspace-search');if(next){next.focus();next.setSelectionRange(next.value.length,next.value.length);}}});
    var cards=entries.map(function(n){return el('article',{class:'workspace-note'},el('div',{class:'workspace-note-head'},button(n.row.name,function(){dossier(n.slug);},'protocol-link'),el('small',{text:n.updated?'Updated '+new Date(n.updated).toLocaleString():'Saved locally'})),el('p',{class:'muted',text:n.row.category||'Unclassified'}),el('p',{class:'workspace-note-copy',text:n.text||'No note text yet.'}),el('label',{class:'filter-control'},el('span',{text:'Research tags · comma separated'}),el('input',{value:n.tags,placeholder:'e.g. diligence, bridge, follow-up',onchange:function(){tagMap[n.slug]=this.value;times[n.slug]=new Date().toISOString();putMap('token-radar.tags.v1',tagMap);putMap('token-radar.note-times.v1',times);render();}})));});
    var heading=el('section',{class:'workspace-hero'},el('div',{class:'workspace-hero-copy'},el('div',{class:'workspace-eyebrow'},el('span',{class:'workspace-eyebrow-dot'}),'RESEARCH INTELLIGENCE / PRIVATE DESK'),el('h1',{text:'Research workspace'}),el('p',{text:'A focused space for protocol intelligence, personal diligence notes, and research tags.'}),el('div',{class:'workspace-trust'},el('span',null,'LOCAL STORAGE'),el('span',null,'·'),el('span',null,'PRIVATE TO THIS BROWSER'))),el('div',{class:'workspace-hero-action'},button('Explore protocols',function(){navigate('discovery');},'button button-primary')));
    var stats=el('div',{class:'workspace-stats'},el('div',{class:'workspace-stat'},el('span',{class:'workspace-stat-label',text:'SAVED NOTES'}),el('strong',{text:number.format(total)}),el('small',{text:'Across your protocol research'})),el('div',{class:'workspace-stat'},el('span',{class:'workspace-stat-label',text:'MATCHING RESULTS'}),el('strong',{text:number.format(entries.length)}),el('small',{text:q?'For the current search':'All saved entries'})),el('div',{class:'workspace-stat'},el('span',{class:'workspace-stat-label',text:'STORAGE'}),el('strong',{text:'LOCAL'}),el('small',{text:'Browser-specific · no cloud sync'})));
    var searchPanel=el('section',{class:'workspace-search-panel'},el('div',{class:'workspace-search-heading'},el('div',null,el('span',{class:'workspace-section-kicker',text:'YOUR KNOWLEDGE BASE'}),el('h2',{text:'Find your research'}),el('p',{text:'Search across protocol names, notes, categories, and tags.'})),el('span',{class:'workspace-result-count',text:number.format(entries.length)+' RESULTS'})),el('div',{class:'workspace-search-control'},el('span',{class:'workspace-search-icon',text:'⌕'}),search),el('div',{class:'workspace-search-hint'},el('span',{text:'TIP'}),el('span',{text:'Try a protocol name, ecosystem, or a diligence tag.'})));
    var content=entries.length?el('div',{class:'workspace-grid'},cards):el('section',{class:'workspace-empty'},el('div',{class:'workspace-empty-mark'},el('span',{text:q?'⌕':'✳'})),el('span',{class:'workspace-section-kicker',text:q?'NO MATCHES FOUND':'YOUR PRIVATE RESEARCH DESK'}),el('h2',{text:q?'No research matches this search':'Your research starts here'}),el('p',{text:q?'Try another protocol name, note keyword, or tag.':'Save notes directly from any protocol dossier. Add context, track questions, and build your own research history.'}),el('div',{class:'workspace-steps'},el('div',{class:'workspace-step'},el('b',{text:'01'}),el('strong',{text:'Discover'}),el('span',{text:'Find a protocol worth investigating.'})),el('div',{class:'workspace-step'},el('b',{text:'02'}),el('strong',{text:'Annotate'}),el('span',{text:'Open its dossier and write a private note.'})),el('div',{class:'workspace-step'},el('b',{text:'03'}),el('strong',{text:'Organize'}),el('span',{text:'Add tags to retrieve your research later.'}))),button(q?'Clear search':'Browse protocol universe',function(){if(q){state.workspaceQ='';render();}else navigate('discovery');},'button button-primary')));
    return el('div',{class:'page workspace-page'},heading,stats,searchPanel,content);
  }
  function dossiersPage() {
    var rows=allRows.filter(function(r){return matches(r,{ignoreFilters:true});});
    return el('div',{class:'page'},pageHeading('PROTOCOL RESEARCH','Protocol dossiers','Browse snapshot profiles. The dataset does not include descriptions or per-protocol source URLs; open a dossier for its available metrics, score breakdown, and local notes.',button('Clear search',function(){state.q='';render();},'button button-quiet')),panel('Dossier directory',number.format(rows.length)+' available profiles · source fields are shown as provided.',table(rows,{favorites:true}), 'table-panel'));
  }
  function rankings() {
    var modeOptions = [['overall', 'Overall'], ['watchlist', 'Competition watchlist'], ['tvl', 'Highest TVL'], ['growth', '7 day growth'], ['ecosystem', 'Ecosystem']];
    var list = boardRows.slice();
    if (state.rankMode === 'watchlist') list = list.filter(competitionRow);
    if (state.rankMode === 'ecosystem' && state.ecosystem !== 'all') list = list.filter(function (r) { return (r.chains || []).indexOf(state.ecosystem) >= 0; });
    list.sort(function (a, b) {
      if (state.rankMode === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (state.rankMode === 'growth') return (b.change_7d === null ? -Infinity : b.change_7d) - (a.change_7d === null ? -Infinity : a.change_7d);
      if (state.rankMode === 'ecosystem' && state.ecosystem === 'all') return a.rank - b.rank;
      return a.rank - b.rank;
    });
    var limit = state.ranking === 'all' ? 200 : Number(state.ranking);
    var size = el('div', { class: 'inline-controls' });
    var mode = el('select', { 'aria-label': 'Ranking mode', onchange: function () { state.rankMode = mode.value; render(); } });
    modeOptions.forEach(function (o) { mode.appendChild(el('option', { value: o[0], text: o[1], selected: state.rankMode === o[0] ? 'selected' : null })); });
    var chain = el('select', { 'aria-label': 'Ranking ecosystem', onchange: function () { state.ecosystem = chain.value; render(); } });
    chain.appendChild(el('option', { value: 'all', text: 'All ecosystems' }));
    Array.from(new Set(boardRows.reduce(function (a, r) { return a.concat(r.chains); }, []))).sort().forEach(function (c) { chain.appendChild(el('option', { value: c, text: c, selected: state.ecosystem === c ? 'selected' : null })); });
    var topN = el('select', { 'aria-label': 'Ranking size', onchange: function () { state.ranking = topN.value; render(); } });
    [['10', 'Top 10'], ['25', 'Top 25'], ['50', 'Top 50'], ['all', 'All 200']].forEach(function (o) { topN.appendChild(el('option', { value: o[0], text: o[1], selected: state.ranking === o[0] ? 'selected' : null })); });
    size.append(mode, state.rankMode === 'ecosystem' ? chain : null, topN);
    var shown = list.slice(0, limit);
    return el('div', { class: 'page' }, pageHeading('RANKING ENGINE · ' + DATA.model_version, 'Opportunity rankings', 'Rankings follow the published implied-value model unless a view explicitly sorts a snapshot metric.'), panel('Ranking scope', 'Watchlist rankings retain the model rank numbers so the original ranking remains visible.', size, 'table-panel'), panel('Ranked protocols', number.format(shown.length) + ' of ' + number.format(list.length) + ' entries · score is not a forecast.', table(shown, { select: true, favorites: true }), 'table-panel'));
  }
  function watchlist() {
    var competitionRows = boardRows.filter(competitionRow);
    var userRows = allRows.filter(favoriteRow);
    var selected = prefs.favoriteTab === 'favorites' ? userRows : competitionRows;
    var tabs = el('div', { class: 'segmented' }, button('Competition list · ' + competitionRows.length, function () { prefs.favoriteTab = 'competition'; savePrefs(); render(); }, prefs.favoriteTab === 'competition' ? 'selected' : ''), button('My favorites · ' + userRows.length, function () { prefs.favoriteTab = 'favorites'; savePrefs(); render(); }, prefs.favoriteTab === 'favorites' ? 'selected' : ''));
    var search = state.q.trim() ? selected.filter(function (r) { return matches(r, { ignoreFilters: true }); }) : selected;
    var actions = button('Export this list', function () { download('resignal-watchlist.csv', toCsv(search)); }, 'button button-quiet');
    var totals = el('div', { class: 'metrics-grid watchlist-stats' }, metric('Protocols in view', number.format(search.length), prefs.favoriteTab === 'competition' ? 'Original competition requirement' : 'Saved only on this browser', '☆'), metric('Aggregate TVL', money(search.reduce(function (s, r) { return s + r.tvl_usd; }, 0)), 'Sum of snapshot TVL fields', 'Σ'), metric('Positive 7d change', number.format(search.filter(function (r) { return r.change_7d > 0; }).length), 'Where the snapshot includes this field', '↗'), metric('Live token entries', number.format(search.filter(function (r) { return r.token_status === 'live'; }).length), 'Identified separately from tokenless ranks', '◉'));
    return el('div', { class: 'page' }, pageHeading('SAVED RESEARCH', 'My watchlist', 'The competition’s original 40-entry list is preserved separately from favorites you save on this device.', actions), totals, panel('Watchlist source', 'Favorite changes are stored in this browser only. The sealed competition list cannot be edited.', tabs, 'table-panel'), panel(prefs.favoriteTab === 'competition' ? 'Competition watchlist' : 'Personal favorites', number.format(search.length) + ' protocols · use global search to narrow the list.', table(search, { select: true, favorites: true }), 'table-panel'));
  }
  function toggleGridRows(rows, key) {
    var list = rows.map(function (r) { return el('label', { class: 'compare-option' }, el('input', { type: 'checkbox', checked: state.compare.indexOf(r.slug) >= 0 ? 'checked' : null, onchange: function () { toggleCompare(r.slug); } }), el('span', null, el('b', { text: r.name }), el('small', { text: r.category || 'Unclassified' })), el('strong', { text: money(r.implied_value_usd || r.mcap_usd) })); });
    return el('div', { class: 'compare-picker' }, list);
  }
  function comparisonSummary(rows) {
    if (rows.length < 2) return el('div', { class: 'empty-panel' }, el('b', { text: 'Choose at least two protocols' }), el('p', { class: 'muted', text: 'Select protocols below or from discovery. You can compare up to five at a time.' }));
    var scored = rows.filter(function (r) { return r.token_status === 'pre-token'; }).sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; });
    var fastest = rows.filter(function (r) { return r.change_7d !== null; }).sort(function (a, b) { return b.change_7d - a.change_7d; })[0];
    return el('div', { class: 'comparison-summary' }, el('span', null, el('small', { text: 'Highest model score · tokenless only' }), el('b', { text: scored.length ? scored[0].name + ' · ' + money(scored[0].implied_value_usd) : 'No scored tokenless protocols selected' })), fastest ? el('span', null, el('small', { text: 'Highest 7 day change' }), el('b', { text: fastest.name + ' · ' + pct(fastest.change_7d) })) : null, el('span', null, el('small', { text: 'Data coverage flags' }), el('b', { text: rows.filter(function (r) { return r.change_7d === null || (r.token_status !== 'live' && r.age_days === null); }).length + ' with missing fields' })));
  }
  function comparisonTable(rows) {
    var fields = [['TVL', function (r) { return money(r.tvl_usd); }], ['7 day change', function (r) { return pct(r.change_7d); }], ['Age', function (r) { return r.token_status === 'live' ? 'Not ranked' : age(r.age_days); }], ['Ecosystem', function (r) { return (r.chains || []).join(', ') || 'Not supplied'; }], ['Category', function (r) { return r.category || 'Not supplied'; }], ['Token status', function (r) { return r.token_status === 'live' ? 'Already trades' : 'Tokenless in snapshot'; }], ['Implied value', function (r) { return r.token_status === 'live' ? 'Not scored' : money(r.implied_value_usd); }], ['Model rank', function (r) { return r.rank ? '#' + r.rank : 'Not ranked'; }], ['Data checks', function (r) { return [r.change_7d === null ? '7d change missing' : '', r.token_status !== 'live' && r.age_days === null ? 'Age missing' : ''].filter(Boolean).join(' · ') || 'No missing fields in shown metrics'; }]];
    var headRow = el('tr', null, el('th', { text: 'Metric' }), rows.map(function (r) {
      return el('th', null, el('span', { text: r.name }), button('×', function () { toggleCompare(r.slug); }, 'remove-compare', 'Remove from comparison'));
    }));
    var body = el('tbody', null, fields.map(function (f) {
      return el('tr', null, el('th', { text: f[0] }), rows.map(function (r) { return el('td', { text: f[1](r) }); }));
    }));
    return el('div', { class: 'table-scroll' }, el('table', { class: 'compare-table' }, el('thead', null, headRow), body));
  }
  function comparePage() {
    var selected = state.compare.map(function (slug) { return allRows.find(function (r) { return r.slug === slug; }); }).filter(Boolean);
    return el('div', { class: 'page' }, pageHeading('SIDE BY SIDE', 'Protocol comparison', 'Compare two to five protocols using fields present in the snapshot. “Data checks” describe missing fields, not an investment risk score.'), panel('Selected protocols', selected.length + ' / 5 selected', el('div', null, comparisonSummary(selected), selected.length >= 2 ? comparisonTable(selected) : null), 'table-panel'), panel('Add protocols', 'Search and select from the scored board and the separate live-token set.', toggleGridRows(visibleRows(), 'compare'), 'table-panel'));
  }
  function markets() {
    var tvl = distributionData('tvl_bands');
    var ageBands = distributionData('age_bands');
    var momentum = distributionData('seven_day_momentum');
    var tvlRanges = { 'Under $10M': ['', '10000000'], '$10M-$25M': ['10000000', '25000000'], '$25M-$50M': ['25000000', '50000000'], '$50M-$100M': ['50000000', '100000000'], '$100M and above': ['100000000', ''] };
    var tvlChart = chart('TVL distribution', 'Tokenless protocols grouped by total value locked.', tvl, 'count', function (d) { var range = tvlRanges[d.band] || ['', '']; goExplore({ status: 'pre-token', tvlMin: range[0], tvlMax: range[1] }); });
    var ageChart = chart('Protocol age distribution', 'Age at snapshot date, based on first listed date.', ageBands, 'count', function (d) { var lookup = { 'Under 90 days': '0-90', '90-365 days': '90-365', '1-3 years': '365-1095', 'Over 3 years': '1095+' }; goExplore({ age: lookup[d.band] || 'unknown', status: 'pre-token' }); });
    var growthChart = chart('Seven-day change buckets', 'Counts from the snapshot field; missing values are shown explicitly.', momentum, 'count', function (d) { var g = d.band; goExplore({ status: 'pre-token', growth: g === 'Missing seven-day change' ? 'missing' : g === 'Flat' ? 'flat' : g === 'Below -20%' || g === '-20% to 0%' ? 'negative' : 'positive' }); });
    var ecosystemChart = chart('Ecosystem TVL', 'Protocols can belong to multiple ecosystems; totals are not mutually exclusive.', chainData(), 'money', function (d) { goExplore({ chain: d.chain }); });
    var tokenSplit=chart('Token status distribution','Ranked tokenless protocols and separate live-token coverage.',[{label:'Tokenless · ranked',value:DATA.rows.length,count:DATA.rows.length},{label:'Token live · separate',value:DATA.live.length,count:DATA.live.length}],'count',function(d){goExplore({status:d.label.indexOf('Tokenless')===0?'pre-token':'live'});});
    var chartSwitch=el('div',{class:'segmented'},button('Bars',function(){prefs.chartType='bars';savePrefs();render();},prefs.chartType!=='table'?'selected':''),button('Values',function(){prefs.chartType='table';savePrefs();render();},prefs.chartType==='table'?'selected':''));
    return el('div', { class: 'page' },
      pageHeading('SNAPSHOT ANALYTICS', 'Market intelligence', 'Snapshot distributions summarize the data available at one point in time; historical trends and live market feeds are unavailable here.',chartSwitch),
      el('div', { class: 'info-banner' }, el('b', { text: 'No historical series in source data' }), el('span', { text: 'Charts below are distributions of this sealed snapshot, not time-series or market forecasts.' })),
      el('div', { class: 'two-column' }, tvlChart, ageChart),
      el('div', { class: 'two-column' }, growthChart, ecosystemChart),
      el('div', { class: 'two-column' }, tokenSplit));
  }
  function ecosystems() {
    var data = chainData();
    var items = data.map(function (c) {
      var rows = boardRows.filter(function (r) { return r.chains.indexOf(c.chain) >= 0; });
      var agedRows = rows.filter(function (r) { return r.age_days !== null; });
      var meanAge = agedRows.length ? agedRows.reduce(function (s, r) { return s + r.age_days; }, 0) / agedRows.length : null;
      var growthUp = rows.filter(function (r) { return r.change_7d > 0; }).length;
      return el('tr', null, el('td', null, button(c.chain, function () { goExplore({ chain: c.chain }); }, 'protocol-link')), el('td', { class: 'numeric', text: number.format(rows.length) }), el('td', { class: 'numeric', text: money(c.value) }), el('td', { class: 'numeric', text: meanAge === null ? 'Unknown' : age(meanAge) }), el('td', { class: 'numeric', text: rows.length ? Math.round(growthUp / rows.length * 100) + '% positive' : '—' }), el('td', null, button('Explore', function () { goExplore({ chain: c.chain }); }, 'text-button')));
    });
    return el('div', { class: 'page' }, pageHeading('ECOSYSTEM RESEARCH', 'Ecosystem analytics', 'Compare protocol coverage, aggregate TVL, age, and observed 7 day changes by chain. Protocol counts overlap when projects span chains.'), panel('Ecosystem snapshot', 'TVL aggregates use only the tokenless ranked board.', el('div', { class: 'table-scroll' }, el('table', { class: 'data-table' }, el('thead', null, el('tr', null, ['Ecosystem', 'Protocol count', 'Aggregate TVL', 'Average age', 'Positive 7d change', ''].map(function (t) { return el('th', { text: t }); }))), el('tbody', null, items))), 'table-panel'));
  }
  function methodology() {
    var row = boardRows[0];
    var example = row ? 'For ' + row.name + ': ' + money(row.tvl_usd) + ' TVL × ' + DATA.model.base_multiple + ' base × ' + row.growth_multiplier + ' growth × ' + row.maturity_multiplier + ' maturity = ' + money(row.implied_value_usd) + '.' : 'No ranked rows are available.';
    return el('div', { class: 'page' }, pageHeading('TRANSPARENT BY DESIGN', 'Scoring methodology', 'The same deterministic function scores every tokenless row. The score prioritizes research; it is not a market valuation, token price, airdrop estimate, or expected return.'), panel('Implied value formula', 'Version ' + DATA.model_version + ' · model constants supplied with this build.', el('div', { class: 'method-content' }, el('code', { class: 'formula-block', text: 'round( TVL × ' + DATA.model.base_multiple + ' × (1 + clamp(7d change, ' + DATA.model.growth_floor + '%, ' + DATA.model.growth_cap + '%) / 100 × ' + DATA.model.growth_weight + ') × (' + DATA.model.maturity_floor + ' + min(age, ' + DATA.model.maturity_days + ' days) / ' + DATA.model.maturity_days + ' × ' + DATA.model.maturity_range + ') )' }), el('div', { class: 'method-grid' }, [['TVL', 'Total value locked from the sealed snapshot.'], ['Seven-day change', 'Clamped to ' + DATA.model.growth_floor + '% through ' + DATA.model.growth_cap + '%, then weighted by ' + DATA.model.growth_weight + '. Missing change is treated as zero by the scorer.'], ['Age', 'Days since first listing, capped at ' + DATA.model.maturity_days + ' days. Missing ages use ' + DATA.model.unknown_age_days + ' days.'], ['Maturity', 'Multiplier starts at ' + DATA.model.maturity_floor + ' and adds up to ' + DATA.model.maturity_range + ' over the maturity window.']].map(function (x) { return el('article', null, el('b', { text: x[0] }), el('p', { class: 'muted', text: x[1] })); })), el('div', { class: 'example-box' }, el('b', { text: 'Snapshot example' }), el('p', { text: example })), el('p', { class: 'warning-note', text: 'Assumptions and limitations: TVL, one seven-day change field, and age are limited proxies. This model does not confirm a token, launch, reward program, safety, or future return. Verify protocol terms, contracts, and risks independently.' })), 'method-panel'));
  }
  function auditPage() {
    var report = AUDIT;
    if (!report) return el('div', { class: 'page' }, pageHeading('DATA QUALITY', 'Data audit & sources', 'Audit data was not included in this build.'), el('div', { class: 'empty-panel' }, el('p', { text: 'Rebuild the dashboard with the snapshot audit output.' })));
    var integ = report.integrity;
    var missingFields = [
      ['7 day change', boardRows.filter(function (r) { return r.change_7d === null; }).length],
      ['Protocol age', boardRows.filter(function (r) { return r.age_days === null; }).length],
      ['Category', boardRows.filter(function (r) { return !r.category; }).length],
      ['Ecosystem', boardRows.filter(function (r) { return !r.chains || !r.chains.length; }).length]
    ];
    var checks = [
      ['Duplicate slugs', integ.duplicate_slugs], ['Non-positive TVL', integ.non_positive_tvl], ['Invalid 7 day change', integ.invalid_growth], ['Invalid ages', integ.invalid_age], ['Invalid ranks', integ.invalid_rank], ['Invalid model values', integ.invalid_implied_value], ['Rows absent from snapshot', integ.rows_missing_from_snapshot], ['Watchlist entries missing', integ.watchlist_missing_from_board]
    ];
    var allGood = checks.every(function (c) { return c[1].length === 0; }) && integ.rank_sequence_is_contiguous;
    var quality = el('div', { class: 'quality-grid' }, checks.map(function (c) { return el('div', { class: 'quality-item' }, el('span', { class: 'quality-mark ' + (c[1].length ? 'bad' : 'good'), text: c[1].length ? '!' : '✓' }), el('span', { text: c[0] }), el('b', { text: number.format(c[1].length) })); }), el('div', { class: 'quality-item' }, el('span', { class: 'quality-mark ' + (integ.rank_sequence_is_contiguous ? 'good' : 'bad'), text: integ.rank_sequence_is_contiguous ? '✓' : '!' }), el('span', { text: 'Contiguous rank sequence' }), el('b', { text: integ.rank_sequence_is_contiguous ? 'Yes' : 'No' })));
    var missing = el('div', { class: 'quality-grid' }, missingFields.map(function (f) { return el('div', { class: 'quality-item' }, el('span', { class: 'quality-mark ' + (f[1] ? 'bad' : 'good'), text: f[1] ? '!' : '✓' }), el('span', { text: f[0] + ' missing' }), el('b', { text: number.format(f[1]) })); }));
    var snapshot = el('dl', { class: 'metadata-grid' });
    [['Schema', report.schema], ['As of', report.snapshot.as_of], ['Source', report.snapshot.source], ['TVL floor', money(report.snapshot.floor_usd)], ['Protocols in snapshot', number.format(report.coverage.snapshot_protocols)], ['Ranked tokenless rows', number.format(report.coverage.pre_token_rows)], ['Separate live token rows', number.format(report.coverage.live_token_rows)], ['Competition watchlist coverage', report.coverage.watchlist.present + ' / ' + report.coverage.watchlist.total + ' (' + report.coverage.watchlist.coverage_pct + '%)']].forEach(function (p) { snapshot.append(el('dt', { text: p[0] }), el('dd', { text: p[1] })); });
    var audit = el('a', { class: 'button button-quiet', href: '#', onclick: function (e) { e.preventDefault(); download('resignal-audit.json', JSON.stringify(Object.assign({ product: 'ReSignal by RemuStudio' }, report), null, 2), 'application/json'); } }, 'Download audit JSON');
    return el('div', { class: 'page' }, pageHeading('PROVENANCE & VALIDATION', 'Data audit & sources', 'Every displayed metric can be traced to the sealed dataset. Snapshot fields are not live market data.', audit), panel('Snapshot metadata', 'Source label supplied by the snapshot input; no network refresh is active.', snapshot, 'table-panel'), panel('Data validation', allGood ? 'All implemented integrity checks passed.' : 'One or more integrity checks need review.', quality, 'table-panel'), panel('Field completeness · ranked tokenless set', 'Missing values are shown as unavailable; they are not filled from outside sources.', missing, 'table-panel'), panel('Source and scope', 'This dashboard preserves the 40-entry competition watchlist, the ranked tokenless board, and the separate live token set.', el('div', { class: 'source-box' }, el('p', { text: 'Snapshot source: ' + report.snapshot.source }), el('p', { text: 'Snapshot date: ' + report.snapshot.as_of + '. Changes are only the source snapshot’s 7 day field; no previous snapshots are bundled.' }), el('p', { text: 'Missing or invalid data is surfaced as unavailable. The downloadable report contains the detailed validation lists.' }), audit), 'table-panel'));
  }
  function download(filename, body, type) {
    var blob = new Blob([body], { type: type || 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }
  function toCsv(rows) {
    var keys = ['rank', 'name', 'slug', 'category', 'chains', 'tvl_usd', 'change_7d', 'age_days', 'token_status', 'implied_value_usd', 'mcap_usd'];
    var quote = function (v) { return '"' + String(v == null ? '' : Array.isArray(v) ? v.join('|') : v).replace(/"/g, '""') + '"'; };
    return [['product'].concat(keys).join(','), rows.map(function (r) { return [quote('ReSignal by RemuStudio')].concat(keys.map(function (k) { return quote(r[k]); })).join(','); }).join('\r\n')].join('\r\n');
  }
  function exportsPage() {
    var selected = state.compare.map(function (s) { return allRows.find(function (r) { return r.slug === s; }); }).filter(Boolean);
    var favorites = allRows.filter(favoriteRow);
    var options = [
      ['Full protocol ranking · CSV', 'Tokenless rank, TVL, 7 day change, age, status, implied score, and market cap where available.', function () { download('resignal-ranking.csv', toCsv(allRows)); }],
      ['Full protocol dataset · JSON', 'All rows available to this dashboard, including token status.', function () { download('resignal-protocols.json', JSON.stringify({ product: 'ReSignal by RemuStudio', as_of: DATA.as_of, source: DATA.source, rows: allRows }, null, 2), 'application/json'); }],
      ['Personal favorites · CSV', favorites.length + ' favorites stored in this browser.', function () { download('resignal-favorites.csv', toCsv(favorites)); }],
      ['Research workspace · JSON', Object.keys(noteMap).length + ' protocol notes and local annotations.', function () { download('resignal-workspace.json', JSON.stringify({product:'ReSignal by RemuStudio',as_of:DATA.as_of,notes:noteMap,tags:getMap('token-radar.tags.v1'),updated:getMap('token-radar.note-times.v1')},null,2), 'application/json'); }],
      ['Comparison · CSV', selected.length + ' selected; choose two to five on the comparison page.', function () { download('resignal-comparison.csv', toCsv(selected)); }],
      ['Snapshot audit · JSON', 'Integrity, coverage, distributions, and concentration from the generated audit.', function () { if (AUDIT) download('resignal-audit.json', JSON.stringify(Object.assign({ product: 'ReSignal by RemuStudio' }, AUDIT), null, 2), 'application/json'); }]
    ];
    return el('div', { class: 'page' }, pageHeading('PORTABLE RESEARCH', 'Export center', 'Download the data currently available in your browser. Exports do not add live or historical fields.'), el('div', { class: 'export-grid' }, options.map(function (o) { return el('article', { class: 'export-card' }, el('span', { class: 'export-icon', text: '⇩' }), el('h2', { text: o[0] }), el('p', { class: 'muted', text: o[1] }), button('Download', o[2], 'button button-primary')); })));
  }
  function changelogPage() {
    return el('div',{class:'page'},pageHeading('PRODUCT UPDATES','Changelog','A concise record of shipped changes to ReSignal by RemuStudio.'),panel('Version 2.2.1 · Filter dialog fix','November 30, 2026',el('ul',{class:'help-list'},[
      'Replaced the browser-native filter naming prompt with an accessible in-app dialog that works consistently in embedded and regular browsers.',
      'The dialog validates empty names, supports keyboard submission and Escape, and keeps saved filters local to this browser.',
      'All 17 routes, the command palette, 200 ranked rows, 24 separate live-token entries, and the 40-item competition watchlist remain intact.'
    ].map(function(x){return el('li',{text:x});})),'help-panel'),panel('Earlier product capabilities','The current product includes 17 modules for discovery, snapshot analysis, research, audit, exports, help, and product information.',el('a',{class:'button button-quiet',href:'https://github.com/Shintameru111/token-radar/blob/main/CHANGELOG.md',target:'_blank',rel:'noopener noreferrer',text:'View repository changelog'}),'help-panel'));
  }
  function helpPage() {
    var issues=el('a',{class:'button button-quiet',href:'https://github.com/Shintameru111/token-radar/issues',target:'_blank',rel:'noopener noreferrer',text:'Open GitHub issues'});
    return el('div',{class:'page'},pageHeading('PRODUCT GUIDE','Help & feedback','Practical guidance for research workflows and honest interpretation of this snapshot.'),panel('Working in ReSignal','Use discovery to combine filters, save useful filter sets locally, then open dossiers to inspect individual fields and model inputs.',el('ul',{class:'help-list'},[
      'Press Ctrl+K or Cmd+K to open the command palette. Press / to focus protocol search.',
      'Press Escape to close an open dialog or snapshot activity panel.',
      'Compare two to five protocols. Notes, favorites, tags, searches, and saved filters remain in this browser only.',
      'The app uses one dated snapshot. It has no live market feed or historical series; tokenless implied values are research prioritization heuristics.'
    ].map(function(x){return el('li',{text:x});}))),panel('Feedback and privacy','Report product issues through the repository. Do not include private keys, wallet secrets, or other sensitive information in public issue reports.',el('div',null,issues,el('p',{class:'muted',text:'Personal research stays in this browser and is not synchronized to an account or server.'})),'help-panel'));
  }
  function openPalette() {
    var existing=document.getElementById('command-palette');if(existing){existing.showModal();var old=existing.querySelector('input');if(old)old.focus();return;}
    state.paletteQuery='';
    var dialog=el('dialog',{id:'command-palette',class:'command-dialog','aria-label':'Command palette'});
    var input=el('input',{type:'search',class:'command-input',placeholder:'Go to a page or find a protocol…','aria-label':'Search commands and protocols',autocomplete:'off'});
    var results=el('div',{class:'command-results','role':'group','aria-label':'Matching pages and protocols'});
    function paint(){
      var q=input.value.trim().toLowerCase();results.textContent='';
      var pages=ROUTES.filter(function(r){return !q||r.label.toLowerCase().indexOf(q)>=0;}).map(function(r){return button(r.label+'  ·  Page',function(){dialog.close();navigate(r.id);},'command-option','Open '+r.label);});
      var protocols=q?allRows.filter(function(r){return [r.name,r.slug,r.category,(r.chains||[]).join(' ')].join(' ').toLowerCase().indexOf(q)>=0;}).slice(0,8).map(function(r){return button(r.name+'  ·  '+(r.token_status==='live'?'Live token':'Rank #'+r.rank),function(){dialog.close();dossier(r.slug);},'command-option','Open '+r.name+' dossier');}):[];
      pages.concat(protocols).forEach(function(b){results.appendChild(b);});
      if(!pages.length&&!protocols.length)results.appendChild(el('p',{class:'empty-state',text:'No matching pages or protocols.'}));
    }
    input.addEventListener('input',paint);input.addEventListener('keydown',function(e){if(e.key==='Enter'){var first=results.querySelector('button');if(first)first.click();}});
    dialog.addEventListener('click',function(e){if(e.target===dialog)dialog.close();});
    dialog.append(el('div',{class:'command-heading'},el('strong',{text:'ReSignal command palette'}),el('span',{class:'muted',text:'ESC to close'})),input,results);
    root.appendChild(dialog);paint();dialog.showModal();input.focus();
  }
  function settings() {
    var themes = el('div', { class: 'segmented' }, button('System', function () { prefs.theme = 'system'; savePrefs(); render(); }, prefs.theme === 'system' ? 'selected' : ''), button('Dark', function () { prefs.theme = 'dark'; savePrefs(); render(); }, prefs.theme === 'dark' ? 'selected' : ''), button('Light', function () { prefs.theme = 'light'; savePrefs(); render(); }, prefs.theme === 'light' ? 'selected' : ''));
    var density = el('div', { class: 'segmented' }, button('Comfortable', function () { prefs.density = 'comfortable'; savePrefs(); render(); }, prefs.density === 'comfortable' ? 'selected' : ''), button('Compact', function () { prefs.density = 'compact'; savePrefs(); render(); }, prefs.density === 'compact' ? 'selected' : ''));
    var sidebar = button(prefs.collapsed ? 'Expand sidebar' : 'Collapse sidebar', function () { prefs.collapsed = !prefs.collapsed; savePrefs(); render(); }, 'button button-quiet');
    var defaultView = el('select', { 'aria-label': 'Default dashboard view', onchange: function () { prefs.defaultRoute = defaultView.value; savePrefs(); } });
    ROUTES.forEach(function (r) { defaultView.appendChild(el('option', { value: r.id, text: r.label, selected: prefs.defaultRoute === r.id ? 'selected' : null })); });
    var reset = button('Reset local preferences', function () { try { [STORE,'token-radar.favorites.v1','token-radar.notes.v1','token-radar.tags.v1','token-radar.note-times.v1',FILTER_STORE,SEARCH_STORE].forEach(function(k){localStorage.removeItem(k);}); } catch (_) {} prefs = Object.assign({}, defaults, {theme:'system'}); favoriteIds = {}; noteMap = {}; render(); }, 'button button-danger');
    var charts=el('div',{class:'segmented'},button('Bars',function(){prefs.chartType='bars';savePrefs();render();},prefs.chartType!=='table'?'selected':''),button('Values',function(){prefs.chartType='table';savePrefs();render();},prefs.chartType==='table'?'selected':''));
    return el('div', { class: 'page' }, pageHeading('PERSONALIZE', 'Settings', 'Preferences and favorites stay in this browser. The competition watchlist and scored dataset remain unchanged.'), panel('Appearance', 'Choose a comfortable display for your research session.', el('div', { class: 'settings-list' }, el('div', null, el('b', { text: 'Color theme' }), el('p', { class: 'muted', text: 'System follows your device setting. Dark and light can be selected directly.' }), themes), el('div', null, el('b', { text: 'Table density' }), el('p', { class: 'muted', text: 'Change row spacing throughout the dashboard.' }), density), el('div', null, el('b', { text: 'Chart style' }), el('p', { class: 'muted', text: 'Switch analytical distributions between bars and compact values.' }), charts), el('div', null, el('b', { text: 'Navigation' }), el('p', { class: 'muted', text: 'Save a collapsed sidebar for more room.' }), sidebar), el('div', null, el('b', { text: 'Default dashboard view' }), el('p', { class: 'muted', text: 'Used when opening the app without a route in the URL.' }), defaultView), el('div', null, el('b', { text: 'Local data' }), el('p', { class: 'muted', text: 'Clear favorites, notes, tags, saved filters, searches, and visual preferences from this browser.' }), reset)), 'settings-panel'), panel('Data preferences', 'Snapshot source: ' + DATA.source + ' · ' + DATA.as_of + '. Live refresh is unavailable in the current dataset.', el('div', { class: 'info-banner' }, el('span', { text: 'No account or server sync is used for personal preferences.' })), 'settings-panel'));
  }
  function aboutPage() {
    return el('div', { class: 'page' }, pageHeading('ABOUT THE PLATFORM', 'ReSignal', 'Discover. Analyze. Anticipate.'), panel('ReSignal by RemuStudio', 'Blockchain Protocol Intelligence & Research Platform · Version ' + APP_VERSION, el('div', { class: 'about-copy' }, el('p', { text: 'ReSignal helps researchers explore blockchain protocols through reproducible, transparent snapshot analysis.' }), el('p', { text: 'The dashboard combines protocol discovery, opportunity screening, rankings, comparison, dossiers, ecosystem analytics, and private research notes in one workspace.' }), el('p', { text: 'Analysis is based on the dated snapshot shown in the dashboard. Modeled scores are prioritization heuristics, not token valuations, financial advice, or forecasts. Live-token protocols remain separate from tokenless model ranks.' }), el('a', { class: 'button button-quiet', href: 'https://github.com/Shintameru111/token-radar', target: '_blank', rel: 'noopener noreferrer', text: 'Source repository' })), 'about-panel'), panel('Product identity', 'ReSignal is a RemuStudio product.', el('div', { class: 'about-brand' }, el('span', { class: 'brand-mark', html: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 29V11h11a7 7 0 0 1 2.7 13.5L30 31h-7l-6-6h-2v6zM15 16v4h5a2 2 0 1 0 0-4z"/><path class="brand-signal" d="M28 12q5 8 0 16"/></svg>' }), el('div', null, el('strong', { text: 'ReSignal' }), el('small', { text: 'by RemuStudio' }))))) ;
  }
  function routePage() {
    return ({ overview: overview, discovery: discovery, markets: markets, radar: opportunityRadar, rankings: rankings, watchlist: watchlist, compare: comparePage, dossiers: dossiersPage, ecosystems: ecosystems, workspace: workspace, methodology: methodology, audit: auditPage, exports: exportsPage, settings: settings, about: aboutPage, changelog:changelogPage, help:helpPage })[state.route]();
  }
  function dossier(slug) {
    var r = allRows.find(function (row) { return row.slug === slug; });
    if (!r) return;
    var dialog = document.getElementById('dossier');
    if (!dialog) { dialog = el('dialog', { id: 'dossier', class: 'dossier-dialog' }); root.appendChild(dialog); }
    dialog.textContent = '';
    var head = el('div', { class: 'dossier-head' }, el('div', null, el('p', { class: 'kicker', text: r.token_status === 'live' ? 'LIVE TOKEN · SNAPSHOT PROFILE' : 'TOKENLESS · RANK #' + r.rank }), el('h2', { text: r.name }), el('p', { class: 'muted', text: (r.category || 'Unclassified') + ' · ' + (r.chains || []).join(', ') })), button('Close', function () { dialog.close(); }, 'button button-quiet'));
    var metrics = el('div', { class: 'dossier-metrics' }, [['TVL', money(r.tvl_usd)], ['7 day change', pct(r.change_7d)], ['Age', r.token_status === 'live' ? 'Not scored' : age(r.age_days)], ['Token status', r.token_status === 'live' ? 'Already trades' : 'Tokenless in snapshot'], [r.token_status === 'live' ? 'Market cap' : 'Implied value', money(r.token_status === 'live' ? r.mcap_usd : r.implied_value_usd)], ['Snapshot date', DATA.as_of]].map(function (x) { return el('div', null, el('small', { text: x[0] }), el('b', { text: x[1] })); }));
    var breakdown = el('div', { class: 'dossier-breakdown' });
    if (r.token_status === 'pre-token') {
      breakdown.append(el('h3', { text: 'Score breakdown' }), el('div', { class: 'method-grid' }, [['Base TVL factor', money(r.tvl_usd * DATA.model.base_multiple)], ['Growth multiplier', String(r.growth_multiplier)], ['Maturity multiplier', String(r.maturity_multiplier)], ['Recomputed result', money(recompute(r))]].map(function (x) { return el('div', null, el('small', { text: x[0] }), el('b', { text: x[1] })); })), el('p', { class: 'muted', text: 'This heuristic is a prioritization aid, not a token valuation or return estimate.' }));
    } else breakdown.append(el('h3', { text: 'Market cap is sourced, not modeled' }), el('p', { class: 'muted', text: 'Live-token protocols are shown separately and are excluded from tokenless ranking scores.' }));
    var farmSteps = Array.isArray(r.farm_steps) ? r.farm_steps : [];
    var farmPanel = r.token_status === 'pre-token'
      ? el('section', { class: 'farm-panel' },
          el('div', { class: 'farm-panel-head' }, el('div', null, el('h3', { text: 'Practical activity plan' }), el('p', { class: 'muted', text: 'Category-aware research checklist · not an airdrop promise' })), el('span', { class: 'farm-count', text: farmSteps.length ? farmSteps.length + ' steps' : 'Build needed' })),
          farmSteps.length
            ? el('ol', { class: 'farm-steps' }, farmSteps.map(function (step) { return el('li', null, el('span', { class: 'farm-step-text', text: step })); }))
            : el('p', { class: 'farm-disclaimer', text: 'This published data file predates the farming-plan update. Rebuild from the competition snapshot to generate protocol-aware steps for this dossier.' }),
          el('p', { class: 'farm-disclaimer', text: 'No verified incentive is implied by this plan. Confirm official links, eligibility, contracts, costs and exit terms before signing any transaction. The snapshot does not contain protocol-specific campaign data.' }))
      : el('section', { class: 'farm-panel' }, el('h3', { text: 'Farming guidance' }), el('p', { class: 'muted', text: 'This protocol already records a token in the snapshot. The pre-token farming plan is not applied.' }));
    var note = el('textarea', { class: 'research-note', rows: '5', placeholder: 'Private research notes for this browser…', 'aria-label': 'Research notes', text: noteMap[slug] || '' });
    var noteStatus = el('small', { class: 'muted note-status', text: noteMap[slug] ? 'Saved in this browser' : 'Notes stay on this device' });
    note.addEventListener('input', function () { noteMap[slug] = note.value; putMap('token-radar.notes.v1', noteMap); var times=getMap('token-radar.note-times.v1');times[slug]=new Date().toISOString();putMap('token-radar.note-times.v1',times);noteStatus.textContent = 'Saved locally'; });
    var source = el('p', { class: 'source-note', text: 'Source: ' + DATA.source + ' · snapshot ' + DATA.as_of + '. No per-protocol external source URL is included in this dataset.' });
    var actions = el('div', { class: 'dossier-actions' }, button(favoriteRow(r) ? '★ Remove favorite' : '☆ Add favorite', function () { toggleFavorite(r.slug); dossier(r.slug); }, 'button button-quiet'), button(state.compare.indexOf(r.slug) >= 0 ? 'Remove comparison' : 'Add to comparison', function () { toggleCompare(r.slug); dossier(r.slug); }, 'button button-quiet'));
    dialog.append(head, metrics, breakdown, farmPanel, el('section', { class: 'dossier-notes' }, el('h3', { text: 'Research notes' }), note, noteStatus), source, actions);
    if (!dialog.open) dialog.showModal();
  }
  function recompute(r) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, r.change_7d === null ? 0 : r.change_7d));
    var gm = 1 + growth / 100 * m.growth_weight;
    var maturity = m.maturity_floor + Math.min(r.age_days === null ? m.unknown_age_days : Math.max(0, r.age_days), m.maturity_days) / m.maturity_days * m.maturity_range;
    return Math.max(1, Math.round(r.tvl_usd * m.base_multiple * gm * maturity));
  }
  function render() {
    document.documentElement.dataset.theme = effectiveTheme();
    document.body.dataset.theme = effectiveTheme();
    document.body.dataset.density = prefs.density;
    root.setAttribute('aria-busy', 'true');
    root.textContent = '';
    var layout = el('div', { class: 'app-layout' + (prefs.collapsed ? ' sidebar-collapsed' : '') });
    var page;
    try { page = routePage(); }
    catch (error) { page = el('div', { class: 'page' }, pageHeading('RENDER ERROR', 'This view could not be loaded', 'The snapshot remains untouched. Try another module or reload the dashboard.'), el('pre', { class: 'warning-note', text: error && error.message ? error.message : 'Unknown rendering error' })); }
    document.title = routeTitle() + ' · ReSignal by RemuStudio';
    var themeMeta=document.querySelector('meta[name="theme-color"]');if(themeMeta)themeMeta.content=effectiveTheme()==='light'?'#f4f7fb':'#080d18';
    layout.append(sidebar(), el('div', { class: 'main-shell' }, topbar(), el('main', { class: 'content', id: 'main-content' }, page), el('footer', { class: 'app-footer' }, el('span', { text: 'ReSignal by RemuStudio · v' + APP_VERSION + ' · model ' + DATA.model_version }), el('span', { text: DATA.source + ' · ' + DATA.as_of }), el('span', { text: 'Snapshot intelligence · no live feed' }))));
    root.appendChild(layout);
    root.setAttribute('aria-busy', 'false');
    if (state.notice) {
      var notice = document.querySelector('.icon-button[aria-expanded="true"]');
      if (notice) notice.focus({ preventScroll: true });
    }
  }
  window.addEventListener('hashchange', function () { routeFromHash(); render(); });
  window.addEventListener('keydown', function (e) { if ((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k') { e.preventDefault();openPalette();return; } if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); var s = document.querySelector('.global-search'); if (s) s.focus(); } if (e.key === 'Escape') { var p=document.getElementById('command-palette');if(p&&p.open)p.close();var d = document.getElementById('dossier'); if (d && d.open) d.close(); if (state.notice) { state.notice = false; render(); } } });
  if(window.matchMedia){var themeQuery=window.matchMedia('(prefers-color-scheme: light)');var onThemeChange=function(){if(prefs.theme==='system')render();};if(themeQuery.addEventListener)themeQuery.addEventListener('change',onThemeChange);else if(themeQuery.addListener)themeQuery.addListener(onThemeChange);}
  routeFromHash();
  render();
})();

