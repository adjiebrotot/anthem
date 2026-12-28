/* The search of the home page and of the library (build/sitefiles.py). Every song is a link already in the page, with
   what it can be found by in data-search; nothing is fetched. */
(function () {
  'use strict';
  var q = document.getElementById('anSearch'), form = document.getElementById('anSearchForm');
  if (!q || !form) return;
  var MAX = 12;                                             // songs shown under the home page's field
  var $ = function (id) { return document.getElementById(id); };
  var count = $('anCount'), none = $('noMatch'), hits = $('anHits');
  var OTHER = { 'ı': 'i', 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ə': 'e', '’': "'", 'ʻ': "'" };

  // "curacao" finds Curaçao, "turkiye" finds Türkiye: Latin letters without their accents, in the text and in the search
  function plain(s) {
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ıøłđðßæœə’ʻ]/g, function (c) { return OTHER[c]; })
      .replace(/\s+/g, ' ').trim();
  }
  var songs = Array.prototype.map.call(document.querySelectorAll('.an-row'), function (a) {
    return { a: a, text: plain(a.getAttribute('data-search')) };
  });
  // Every word typed must be there, in any order. Words that fit every song are left out: "japan national anthem" is a
  // search for "japan", "national anthem" alone finds all.
  function words(s) {
    return plain(s).split(' ').filter(function (w) { return w && !/^(the|of|national|anthems?|songs?)$/.test(w); });
  }
  // how well one word fits, best first: the name starts with it, a word of the name does (or of the country's other
  // names), a word of the rest does, it is somewhere inside; -1: not there
  function fit(text, w) {
    var at = text.indexOf(w), word = text.indexOf(' ' + w);
    return at < 0 ? -1 : at === 0 ? 0 : word < 0 ? 3 : word < text.indexOf('|') ? 1 : 2;
  }
  function rank(s, ws) {
    var worst = 0;
    for (var i = 0; i < ws.length; i++) {
      var f = fit(s.text, ws[i]);
      if (f < 0) return -1;
      worst = Math.max(worst, f);
    }
    return worst;
  }
  function say(n) { count.textContent = n + (n === 1 ? ' song' : ' songs') + ' found.'; }

  if (hits) {                                               // home
    // the home page had the list and its filters once: an old address with one goes to the library
    if (/[?&](q|type|country)=/.test(location.search)) { location.replace('/library/' + location.search); return; }
    var all = $('anAll'), found = [];
    var look = function () {
      var v = words(q.value), any = !!q.value.trim();
      found = any ? songs.map(function (s) { return { a: s.a, r: rank(s, v) }; }).filter(function (s) { return s.r >= 0; }) : [];
      found.sort(function (x, y) { return x.r - y.r; });    // stable: by country within a rank
      songs.forEach(function (s) { s.a.hidden = true; });
      found.slice(0, MAX).forEach(function (s) { s.a.hidden = false; s.a.parentNode.appendChild(s.a); });   // in this order for the Tab key too
      hits.hidden = !any;
      $('hmRegions').hidden = any;
      none.hidden = !any || found.length > 0;
      all.hidden = found.length <= MAX;
      all.href = '/library/?q=' + encodeURIComponent(q.value.trim());
      all.textContent = 'See all ' + found.length + ' in the library';
      if (any) say(found.length); else count.textContent = '';
    };
    q.addEventListener('input', look);
    form.addEventListener('submit', function (ev) {         // Enter: the only match opens, more than one goes to the library
      look();
      if (!found.length) ev.preventDefault();
      else if (found.length === 1) { ev.preventDefault(); location.href = found[0].a.href; }
    });
    if (q.value) look();                                    // the browser put the words back (Back button)
    window.addEventListener('pageshow', function () { if (q.value) look(); });
    return;
  }

  // library: the words and one region (#asia) together; both stay in the address, so a list can be shared
  document.documentElement.classList.add('lib-js');
  var groups = Array.prototype.slice.call(document.querySelectorAll('.lib-region'));
  var subs = Array.prototype.slice.call(document.querySelectorAll('.lib-sub'));      // the countries in Other songs
  var chips = Array.prototype.slice.call(document.querySelectorAll('#libRegions .chip'));
  var region = 'all';
  function apply() {
    var v = words(q.value), n = 0;
    songs.forEach(function (s) { s.a.hidden = rank(s, v) < 0; });
    groups.forEach(function (g) {
      var k = g.querySelectorAll('.an-row:not([hidden])').length;
      g.hidden = !k || (region !== 'all' && g.id !== region);
      g.querySelector('h2 span').textContent = k;
      if (!g.hidden) n += k;
    });
    subs.forEach(function (g) {
      var k = g.querySelectorAll('.an-row:not([hidden])').length;
      g.hidden = !k;
      g.querySelector('h3 span').textContent = k;
    });
    chips.forEach(function (c) {
      if (c.hash === '#' + region) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current');
    });
    none.hidden = n > 0;
    say(n);
  }
  function keep() {
    var v = q.value.trim();
    history.replaceState(null, '', location.pathname + (v ? '?q=' + encodeURIComponent(v) : '') + (region === 'all' ? '' : '#' + region));
  }
  function fromHash() {
    var h = location.hash.slice(1);
    region = groups.some(function (g) { return g.id === h; }) ? h : 'all';
  }
  var old = new URLSearchParams(location.search);
  if (old.get('q')) q.value = old.get('q');
  fromHash();
  if (old.get('country') && old.get('country') !== 'all' && !q.value) q.value = old.get('country').replace(/-/g, ' ');   // the old filters
  if (/^(official|political|patriotic)$/.test(old.get('type') || '') && region === 'all') region = 'other-songs';
  apply();
  if (old.get('country') || old.get('type')) keep();
  q.addEventListener('input', function () { apply(); keep(); });
  form.addEventListener('submit', function (ev) { ev.preventDefault(); q.blur(); });
  chips.forEach(function (c) {
    c.addEventListener('click', function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      ev.preventDefault();
      region = c.hash.slice(1); apply(); keep();
    });
  });
  window.addEventListener('hashchange', function () { fromHash(); apply(); });
  $('anClear').addEventListener('click', function () { q.value = ''; region = 'all'; apply(); keep(); q.focus(); });
})();
