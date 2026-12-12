/* Anthem Madness pages: theme toggle, instrument menu, home filters, ad units (the score, player and PDF: score.js). */
(function () {
  'use strict';
  var body = document.body;

  // theme: theme.js sets the starting class and saves a reader's click; the click itself is ours
  var t = document.getElementById('themeToggle');
  if (t) t.addEventListener('click', function () {
    var light = !body.classList.contains('light');
    body.classList.toggle('light', light);
    document.documentElement.setAttribute('data-abt-theme', light ? 'light' : 'dark');
  });

  // instrument menu: each instrument is its own page
  var sel = document.getElementById('instSel');
  if (sel) sel.addEventListener('change', function () { if (sel.value && sel.value !== location.pathname) location.href = sel.value; });

  /* home: the filter row (keyword, Type, Country; as on tool.adjiebrotots.com). A card shows when it matches all
     three; a region, then a group, with no card left hides whole. The choice is kept in the address (?type=&country=&q=)
     so a filtered list can be shared. */
  var form = document.getElementById('anFilters');
  if (form) {
    var q = document.getElementById('anSearch'), ty = document.getElementById('anType'), co = document.getElementById('anCountry');
    var count = document.getElementById('anCount'), nm = document.getElementById('noMatch');
    var apply = function (keep) {
      var v = q.value.trim().toLowerCase(), t = ty.value, c = co.value, n = 0;
      Array.prototype.forEach.call(document.querySelectorAll('.an-group'), function (g) {
        var inGroup = 0;
        Array.prototype.forEach.call(g.querySelectorAll('.region'), function (r) {
          var shown = 0;
          Array.prototype.forEach.call(r.querySelectorAll('.an-card'), function (a) {
            var on = (t === 'all' || a.getAttribute('data-type') === t) && (c === 'all' || a.getAttribute('data-country') === c)
              && (!v || a.getAttribute('data-search').indexOf(v) >= 0);
            a.hidden = !on; if (on) shown++;
          });
          r.hidden = !shown; inGroup += shown;
        });
        g.hidden = !inGroup; n += inGroup;
      });
      count.textContent = 'Showing ' + n + (n === 1 ? ' song.' : ' songs.');
      nm.hidden = n > 0;
      form.classList.toggle('is-set', !!v || t !== 'all' || c !== 'all');
      if (keep !== false && history.replaceState) {
        var p = new URLSearchParams();
        if (t !== 'all') p.set('type', t);
        if (c !== 'all') p.set('country', c);
        if (v) p.set('q', q.value.trim());
        var s = p.toString();
        history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
      }
      fitRegionAds();
    };
    var pick = function (sel, val) {
      if (val && Array.prototype.some.call(sel.options, function (o) { return o.value === val; })) sel.value = val;
    };
    var start = new URLSearchParams(location.search);
    pick(ty, start.get('type')); pick(co, start.get('country'));
    if (start.get('q')) q.value = start.get('q');
    q.addEventListener('input', apply);
    ty.addEventListener('change', apply);
    co.addEventListener('change', apply);
    form.addEventListener('submit', function (ev) { ev.preventDefault(); apply(); });
    form.addEventListener('reset', function () { requestAnimationFrame(apply); });
    var clear = document.getElementById('anClear');
    if (clear) clear.addEventListener('click', function () { form.reset(); });
    // on a phone the two selects and Reset fold behind "More filters" (CSS folds them below 640px)
    var panel = form.closest('.filter-panel'), fold = document.getElementById('filterFold');
    if (panel && fold) {
      panel.classList.add('can-fold');
      fold.hidden = false;
      if (ty.value !== 'all' || co.value !== 'all') { panel.classList.add('is-open'); fold.setAttribute('aria-expanded', 'true'); fold.textContent = 'Fewer filters'; }
      fold.addEventListener('click', function () {
        var open = panel.classList.toggle('is-open');
        fold.setAttribute('aria-expanded', String(open));
        fold.textContent = open ? 'Fewer filters' : 'More filters';
      });
    }
    if (location.search) apply(false);
  }

  /* home: the banner after each region sits in the empty cells of the grid's last row when there are two or more,
     else on a row of its own under the cards (must run before the ads are filled: they take the width they get) */
  function cols(g) { return getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length || 1; }
  function fitRegionAds() {
    document.querySelectorAll('.region .an-grid').forEach(function (g) {
      var cell = g.querySelector('.ad-cell');
      if (!cell) return;
      var n = g.querySelectorAll('.an-card:not([hidden])').length, c = cols(g), gap = n % c ? c - n % c : 0;
      cell.style.gridColumn = gap >= 2 ? 'span ' + gap : '1 / -1';
      cell.classList.toggle('is-inline', gap >= 2);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fitRegionAds); else fitRegionAds();
  window.addEventListener('resize', fitRegionAds);

  /* "More national anthems": whole rows only, about eight cards (7 columns: one row; 3 columns: 3 x 3). */
  function fitMore() {
    document.querySelectorAll('.more-anthems .an-grid').forEach(function (g) {
      var cards = g.querySelectorAll('.an-card');
      cards.forEach(function (a) { a.hidden = false; });
      var c = cols(g), rows = Math.max(1, Math.round(8 / c));
      var show = Math.min(cards.length, rows * c);
      if (show < rows * c && show > c) show -= show % c;
      cards.forEach(function (a, i) { a.hidden = i >= show; });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fitMore); else fitMore();
  window.addEventListener('resize', fitMore);

  // off the live site (a preview), show where each ad unit sits instead of asking Google for one
  if (!/(^|\.)adjiebrotots\.com$/.test(location.hostname)) {
    document.documentElement.classList.add('ad-preview');
    Array.prototype.forEach.call(document.querySelectorAll('ins.adsbygoogle'), function (ins) {
      ins.setAttribute('data-preview', ins.getAttribute('data-ad-format') || 'auto');
    });
    return;
  }

  // ad units: fill every visible one
  function fill() {
    Array.prototype.forEach.call(document.querySelectorAll('ins.adsbygoogle'), function (ins) {
      if (ins.getAttribute('data-adsbygoogle-status') || ins.offsetParent === null) return;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
})();
