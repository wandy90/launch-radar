// Launch Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, its filters, a per-protocol detail view with the fitted model's breakdown and
// the farm plan board.json itself carries, and the live-token peer set the model was priced from.
// No network: every byte it shows arrived in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', watchOnly: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtX(n) { return (n >= 1 ? 'x' : 'x') + Number(n).toFixed(2); }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('watch') === '1') state.watchOnly = true;
    if (params.get('tab') === 'live') state.tab = 'live';
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchOnly) params.set('watch', '1');
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.peer_odds.pct; bv = b.peer_odds.pct; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Launch Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index, sealed' }),
        el('span', { text: DATA.model_version + ' model, fitted on ' + DATA.fit.peers + ' traded peers' })
      )
    );
  }

  function lede() {
    var top = DATA.rows[0];
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', null, DATA.watchlist_size + ' watchlist protocols, ', el('em', { text: DATA.board_size + ' pre-token rows' }), ', ranked by implied value'),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The radar adds ' + DATA.early_size + ' earlier pre-token protocols below that floor. Each implied value is priced by a model fitted on the snapshot\'s own traded protocols, and carries the range that fit\'s scatter allows. Strongest signal now: ' + (top ? top.name + ' at ' + fmtUsd(top.implied_value_usd) + '.' : 'none.') })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Traded peers fitted' }), el('b', { text: String(DATA.fit.peers) })),
        el('div', { class: 'fact' }, el('span', { text: 'Held-out peers within 2x' }), el('b', { text: DATA.fit.validation.within_2x_pct.toFixed(1) + '%' }))
      )
    );
  }

  function strip() {
    var a = DATA.accounting;
    var v = DATA.fit.validation;
    function seg(label, big, sub) {
      return el('div', { class: 'seg' }, el('span', { text: label }), el('b', { text: big }), el('p', { text: sub }));
    }
    return el('section', { class: 'panel stripwrap' },
      el('h2', { text: 'Every protocol in the snapshot, accounted for' }),
      el('div', { class: 'strip' },
        seg('Ranked pre-token', String(a.board_rows), a.watchlist_rows + ' watchlist + ' + a.early_rows + ' early below the floor, each priced and given a farm plan'),
        seg('Already record a token', String(a.tokened), 'Set aside from the ranking; ' + a.fit_peers + ' of them, with a sane cap-to-TVL multiple, are the peers the model is fitted on'),
        seg('Set aside pre-token', String(a.set_aside), 'No token on record, but a wrapped, staked, bridged, exchange or versioned product under the watchlist rule'),
        seg('Held out, not just fitted', 'x' + Math.exp(v.median_abs_log_error).toFixed(1) + ' typical miss', v.peers_tested + ' traded peers tested in ' + v.folds + ' folds: ' + v.within_2x_pct.toFixed(1) + '% priced within 2x of their real market cap')
      ),
      el('p', { class: 'sub', text: 'The three groups sum to all ' + a.total + ' protocols in the sealed snapshot: nothing is silently dropped, and nothing ranked here records a token.' })
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    function select(id, label, values, current, onChange) {
      var s = el('select', { id: id, 'aria-label': label },
        el('option', { value: 'all', text: label === 'Category' ? 'All categories' : 'All chains' }),
        values.map(function (v) { var o = el('option', { value: v, text: v }); if (v === current) o.setAttribute('selected', 'selected'); return o; })
      );
      s.value = current;
      s.addEventListener('change', function () { onChange(s.value); writeHash(); render(); });
      return el('div', { class: 'field' }, el('label', { for: id, text: label }), s);
    }
    var watch = el('input', { type: 'checkbox', id: 'watch' });
    if (state.watchOnly) watch.setAttribute('checked', 'checked');
    watch.addEventListener('change', function () { state.watchOnly = watch.checked; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token peers', onclick: function () { state.tab = 'live'; writeHash(); render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      select('category', 'Category', categories, state.category, function (v) { state.category = v; }),
      select('chain', 'Chain', chains, state.chain, function (v) { state.chain = v; }),
      el('div', { class: 'field check' }, watch, el('span', { text: 'Watchlist only' })),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' traded peers shown' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { class: 'sub', text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchOnly = false; writeHash(); render(); } })
      ));
    }
    var max = Math.max.apply(null, list.map(function (r) { return r.implied_value_usd; })) || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var nameCell = el('td', null, el('div', { class: 'name' },
        el('b', null, r.name, r.watchlist ? el('span', { class: 'badge', text: 'WATCHLIST' }) : null),
        el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
      ));
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        nameCell,
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', null, el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }), el('span', { class: 'range num', text: fmtUsd(r.range_low_usd) + ' - ' + fmtUsd(r.range_high_usd) }))
        )),
        el('td', null, el('span', { class: 'num odds', text: r.peer_odds.pct.toFixed(1) + '%' }), el('span', { class: 'range', text: 'of ' + r.peer_odds.band_peers + ' size peers' })),
        el('td', null, el('span', { class: 'chip ' + r.farm_verdict.tier.toLowerCase().replace(' ', '-') , text: r.farm_verdict.tier }), el('span', { class: 'range', text: fmtUsd(r.farm_verdict.burden_usd) + ' burden - ' + fmtUsd(r.farm_verdict.capital_usd) + ' in' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first, each with its band interquartile range, its peer odds (the tokened share of its TVL band) and its costed farm verdict. Select a row for its model breakdown and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            sortHeader('odds', 'Peer odds'),
            el('th', { scope: 'col', text: 'Farm verdict' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: r.symbol || 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + 'x' : 'n/a' }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'The peer set: these protocols already trade, so their market cap is a fact, not a model. The radar\'s prices are fitted on records like these, and they are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Symbol' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Cap / TVL' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function bandLabel(b) {
    var lo = b.min_tvl === 0 ? 'under ' + fmtUsd(b.max_tvl) : fmtUsd(b.min_tvl) + (b.max_tvl ? ' - ' + fmtUsd(b.max_tvl) : '+');
    return lo;
  }
  function modelPanel() {
    var f = DATA.fit;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is priced' }),
      el('p', { class: 'sub', text: 'No flat multiple and no hand-picked names. The base price is a banded peer multiple: TVL times the pricing multiple of the ' + f.peers + ' traded peers in the same TVL band (each band\'s geometric mean, shrunk toward the global median so thin bands stay honest), because in this snapshot size rules - small protocols\' tokens trade at far richer multiples of TVL than large ones. A size slope then prices size within the band, a category factor (the shrunk median residual of the category\'s own traded peers) adjusts the base, and growth and age terms fitted on the peers\' residuals, ridge-shrunk toward zero, move it only a little: among traded peers one hot week barely predicted a richer launch, and the model says so rather than pretending otherwise.' }),
      el('div', { class: 'formula', text: 'value = TVL x band multiple x size factor x category factor x chain factor x exp(' + f.growth_slope.toFixed(3) + ' x growth) x exp(' + f.age_slope.toFixed(3) + ' x years listed)' }),
      el('div', { class: 'bandchart' },
        f.bands.map(function (b) {
          var lo = Math.log(0.01), hi = Math.log(2);
          var pct = function (v) { return Math.max(0, Math.min(100, ((Math.log(Math.max(0.001, v)) - lo) / (hi - lo)) * 100)); };
          return el('div', { class: 'bandrow' },
            el('span', { class: 'bandlab', text: 'TVL ' + bandLabel(b) }),
            el('div', { class: 'bandtrack' },
              el('i', { class: 'bandiqr', style: 'left:' + pct(b.p25_multiple) + '%;width:' + Math.max(2, pct(b.p75_multiple) - pct(b.p25_multiple)) + '%' }),
              el('i', { class: 'bandmed', style: 'left:' + pct(b.median_multiple) + '%' })
            ),
            el('span', { class: 'bandval num', text: b.median_multiple.toFixed(3) + 'x - ' + b.peers + ' peers' })
          );
        }),
        el('p', { class: 'sub', text: 'Each band: the pricing multiple (tick) inside the middle half of its traded peers\' multiples (bar), on a log scale from 0.01x to 2x.' })
      ),
      el('div', { class: 'coefs' },
        el('div', { class: 'coef' }, el('span', { text: 'Size slope (fitted)' }), el('b', { class: 'num', text: f.size_slope.toFixed(3) })),
        el('div', { class: 'coef' }, el('span', { text: 'Growth term (fitted, shrunk)' }), el('b', { class: 'num', text: f.growth_slope.toFixed(3) })),
        el('div', { class: 'coef' }, el('span', { text: 'Age term / year (fitted, shrunk)' }), el('b', { class: 'num', text: f.age_slope.toFixed(3) })),
        el('div', { class: 'coef' }, el('span', { text: 'Chain-count term (fitted, shrunk)' }), el('b', { class: 'num', text: f.chain_slope.toFixed(3) })),
        el('div', { class: 'coef' }, el('span', { text: 'Median peer cap / TVL' }), el('b', { class: 'num', text: f.median_multiple.toFixed(3) + 'x' })),
        el('div', { class: 'coef' }, el('span', { text: 'Held-out median error' }), el('b', { class: 'num', text: 'x' + Math.exp(f.validation.median_abs_log_error).toFixed(1) })),
        el('div', { class: 'coef' }, el('span', { text: 'Held-out within 2x / 3x' }), el('b', { class: 'num', text: f.validation.within_2x_pct.toFixed(1) + '% / ' + f.validation.within_3x_pct.toFixed(1) + '%' }))
      ),
      el('p', { class: 'sub', text: 'Tested, not just fitted: the program splits the traded peers in two by a hash of the slug, fits on one half and prices the other, then swaps. On peers the model never fitted, the typical miss is x' + Math.exp(f.validation.median_abs_log_error).toFixed(1) + ' and ' + f.validation.within_2x_pct.toFixed(1) + '% land within 2x of the real market cap. That is the honest accuracy of any model on one snapshot, which is why every row carries its band\'s range beside its price.' }),
      el('p', { class: 'sub', text: 'Growth is the seven-day TVL change clamped to ' + DATA.model.growth_floor + '%..+' + DATA.model.growth_cap + '%; age is capped at five years; an unlisted age uses the traded peers\' median age. The range on each row is its band\'s interquartile spread: where the middle half of comparable traded peers actually sit. Treat the rank as a claim with error bars, never as a price. The same fitted function scores every row.' }),
      el('p', { class: 'sub', text: 'Every term was tested the same way before it was kept: fitted on one half of the peers, scored on the other. The chain-count term (a slope on the log of the protocol\'s chain count) survived that test; a log-age term, split up/down growth terms, a |growth| term and finer TVL bands were fitted, tested and left out because held out they did not help.' }),
      el('p', { class: 'sub', text: DATA.peer_odds_note }),
      el('p', { class: 'sub', text: 'Farm verdicts are totalled from each row\'s own plan, never hand-assigned. ' + DATA.verdict_rule })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); render(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var b = row.breakdown;
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watchlist ? ' - watchlist' : ' - early radar') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' - listed ' + (row.listed_at || 'date unknown') + ' - no token on record' })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value, built up' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Peer-priced base (TVL band)' }), el('b', { class: 'num', text: fmtUsd(b.peer_base_usd) })),
        el('div', null, el('span', { text: 'Size slope factor' }), el('b', { class: 'num', text: fmtX(b.size_slope_factor) })),
        el('div', null, el('span', { text: 'Category factor' }), el('b', { class: 'num', text: fmtX(b.category_factor) })),
        el('div', null, el('span', { text: 'Growth factor (7d ' + fmtPct(row.change_7d) + ')' }), el('b', { class: 'num', text: fmtX(b.growth_factor) })),
        el('div', null, el('span', { text: 'Age factor (' + fmtAge(row.age_days) + ' tokenless)' }), el('b', { class: 'num', text: fmtX(b.age_factor) })),
        el('div', null, el('span', { text: 'Chain factor (' + (row.chains ? row.chains.length : 0) + ' chains)' }), el('b', { class: 'num', text: fmtX(b.chain_factor) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Band interquartile range' }), el('b', { class: 'num', text: fmtUsd(row.range_low_usd) + ' - ' + fmtUsd(row.range_high_usd) })),
        el('div', null, el('span', { text: 'Peer odds (tokened share of its TVL band)' }), el('b', { class: 'num', text: row.peer_odds.pct.toFixed(1) + '% of ' + row.peer_odds.band_peers })),
        row.peer_odds.category_pct !== null ? el('div', null, el('span', { text: 'Peer odds (its category, snapshot-wide)' }), el('b', { class: 'num', text: row.peer_odds.category_pct.toFixed(1) + '% of ' + row.peer_odds.category_peers })) : null
      ),
      el('p', { class: 'sub', text: 'TVL ' + fmtUsd(row.tvl_usd) + ' is priced by its TVL band; the six factors multiply out to the board\'s number, the same one board.json carries. An estimate fitted on traded peers, not a price and not a promise of a token. ' + DATA.peer_odds_note })
    ));
    var fv = row.farm_verdict;
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm verdict' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Verdict' }), el('b', null, el('span', { class: 'chip ' + fv.tier.toLowerCase().replace(' ', '-'), text: fv.tier }))),
        el('div', null, el('span', { text: 'Capital committed' }), el('b', { class: 'num', text: fmtUsd(fv.capital_usd) })),
        el('div', null, el('span', { text: 'Cash cost (gas)' }), el('b', { class: 'num', text: fmtUsd(fv.cash_cost_usd) })),
        el('div', null, el('span', { text: 'Active time' }), el('b', { class: 'num', text: fv.active_hours.toFixed(1) + ' h over a ' + fv.hold_days + '-day hold' })),
        el('div', null, el('span', { text: 'Burden (gas + time at $10/h)' }), el('b', { class: 'num', text: fmtUsd(fv.burden_usd) }))
      ),
      el('p', { class: 'sub', text: 'Totalled from the plan below, step by step: the same gas and minutes its steps name. ' + DATA.verdict_rule })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(strip());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    shell.appendChild(el('footer', { text: 'Implied values are this entry\'s own model, fitted only on the sealed snapshot\'s figures. A protocol records no token here; that is DefiLlama\'s record, not proof none exists. Nothing on this page is financial advice.' }));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
  }

  readHash();
  render();
  if (state.selected) openDetail(state.selected);
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
