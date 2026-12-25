/* Anthem Madness pages: theme toggle, instrument menu, home filters, the Saved dialog, ad units (the score, player and
   PDF: score.js). */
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

  /* Saved dialog: the file first, then a note with an ad (as on tool.adjiebrotots.com, shared.js SharedSaved).
     A MIDI link saves at once, as it always did; then this says what was saved and what opens it, with its Close
     button and, below that, an ad (Display 2), and closes at once (its button, Esc, or a click outside). AdSense
     policy, kept on purpose: no countdown and no added wait before the file, the note is real content and comes
     before the ad, the ad is labelled and kept clear of the buttons.
     A PDF takes a while to make (score.js), so it has the same dialog from the click on, which turns into the note
     where it stands:
       var d = AnthemSaved.wait({ title, body, file, stop });
         // body: an element shown while the file is made. file: its name, which keeps its room so nothing moves at
         // the end. stop(): the reader closed it before the file came (see free)
       d.done(name, size, again, act);   // the file has just been saved; again: a second button, act: what it does
       d.fail(title, again, act);        // no file: body now says why
       d.free();                         // let Close work before either
     Close, Esc and a click outside do nothing until done or fail: never longer than the file itself takes. */
  var LIVE = /(^|\.)adjiebrotots\.com$/.test(location.hostname);
  window.AnthemSaved = (function () {
    var GATHER_MS = 600, AD_CLIENT = 'ca-pub-8730116101825381', AD_SLOT = '4447514374';
    var WHERE = 'It is in your downloads folder. ';
    var TIPS = { pdf: 'Print it on A4 paper, or open it on a tablet and play from the screen.',
      mid: 'It opens in MuseScore, GarageBand and most music programs.', other: '' };
    var names = [], gather = 0, overlay = null, adPushed = false, lastFocus = null, job = null;

    document.addEventListener('click', function (e) {     // a MIDI link: the browser saves it, the note follows
      if (e.defaultPrevented || e.button !== 0 || !e.isTrusted) return;
      var a = e.target.closest && e.target.closest('a[download]');
      if (!a) return;
      names.push(a.getAttribute('download') || decodeURIComponent(a.pathname.split('/').pop()));
      clearTimeout(gather);
      gather = setTimeout(show, GATHER_MS);               // a burst of files gets one note
    });

    function $(sel) { return overlay.querySelector(sel); }
    function build() {
      overlay = document.createElement('div');
      overlay.className = 'dl-note-overlay';
      overlay.innerHTML = '<div class="dl-note card" role="dialog" aria-modal="true" aria-labelledby="dlNoteTitle" tabindex="-1">' +
        '<h2 id="dlNoteTitle" aria-live="polite"></h2>' +
        '<div class="dl-note-body"><div class="dl-note-made"><ul class="dl-note-files"></ul><p class="dl-note-tip"></p></div></div>' +
        '<div class="dl-note-actions"><button type="button" class="dl-note-act" hidden></button>' +
        '<button type="button" class="btn btn-ghost dl-note-close">Close</button></div>' +
        '<div class="dl-note-ad"><span class="dl-note-ad-label">Advertisement</span>' +
        '<ins class="adsbygoogle" style="display:block" data-ad-client="' + AD_CLIENT + '" data-ad-slot="' + AD_SLOT + '" data-ad-format="auto" data-full-width-responsive="true"></ins></div></div>';
      if (!LIVE) $('ins').setAttribute('data-preview', 'auto');
      $('.dl-note-close').addEventListener('click', close);
      overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
      overlay.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        if (e.key === 'Tab') keepInside(e);
      });
      body.appendChild(overlay);
    }
    function keepInside(e) {      // Tab goes round the dialog's own buttons, never to the page behind it
      var all = Array.prototype.filter.call(overlay.querySelectorAll('button, a[href], iframe'), function (b) { return !b.disabled && b.offsetParent; });
      if (!all.length) { e.preventDefault(); return; }
      var at = document.activeElement, first = all[0], last = all[all.length - 1];
      if (e.shiftKey ? at === first || all.indexOf(at) < 0 : at === last) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    }
    function isOpen() { return !!overlay && overlay.classList.contains('is-open'); }
    function open() {
      lastFocus = document.activeElement;
      overlay.classList.add('is-open');
      if (adPushed || !LIVE) return;
      adPushed = true;            // once, while it shows, so AdSense can size it
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
      setTimeout(function () {    // no ad (a blocker): the note stands alone, no empty box
        if (!$('ins').hasAttribute('data-adsbygoogle-status')) $('.dl-note-ad').hidden = true;
      }, 2500);
    }
    // what the dialog shows: the files saved, or the body of a job still at work (or failed)
    function face(title, work) {
      $('#dlNoteTitle').textContent = title;
      var old = $('.dl-note-work');
      if (old && old !== work) old.remove();
      if (work) { work.classList.add('dl-note-work'); $('.dl-note-body').appendChild(work); }
      $('.dl-note-made').classList.toggle('is-held', !!work);
      action('');
    }
    function action(label, act) {
      var b = $('.dl-note-act');
      b.hidden = !label; b.textContent = label || ''; b.onclick = act || null;
    }
    function list(files, size) {
      var ul = $('.dl-note-files'), there = Array.prototype.map.call(ul.children, function (li) { return li.getAttribute('data-file'); });
      files.forEach(function (n) {
        if (there.indexOf(n) >= 0) return;               // the same file again is one line
        var li = document.createElement('li');
        li.setAttribute('data-file', n); li.textContent = n;
        if (size) { var sm = document.createElement('small'); sm.textContent = size; li.appendChild(sm); }
        ul.appendChild(li);
      });
      $('.dl-note-tip').textContent = WHERE + (TIPS[files[0].split('.').pop().toLowerCase()] || TIPS.other);
    }
    function show() {
      if (job || !names.length) return;                   // a job at work takes them up when it is done
      var files = names, already = isOpen(); names = [];
      if (!overlay) build();
      if (!already) { $('.dl-note-files').textContent = ''; face('✓ Saved'); }
      list(files);
      if (already) return;
      open();
      $('.dl-note-close').focus();
    }
    function close() {
      if (!isOpen() || (job && !job.free)) return;
      var left = job; job = null;
      overlay.classList.remove('is-open');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      lastFocus = null;
      if (left && left.stop) left.stop();
    }
    function wait(o) {
      var me = job = { stop: o.stop, free: false };
      if (!overlay) build();
      var x = $('.dl-note-close');
      $('.dl-note-files').textContent = '';
      list([o.file], '\u00a0');
      face(o.title, o.body);
      x.disabled = true;
      if (!isOpen()) open();
      $('.dl-note').focus({ preventScroll: true });
      function over() {
        if (me !== job) return false;
        job = null; x.disabled = false;
        return true;
      }
      return {
        free: function () { if (me === job) { me.free = true; x.disabled = false; } },
        done: function (name, size, again, act) {         // a moment later, so the browser's own download shows first
          setTimeout(function () {
            if (!over()) return;
            var more = names.filter(function (n) { return n !== name; }); names = [];
            $('.dl-note-files').textContent = '';
            face('✓ Saved');
            list([name], size);
            if (more.length) list([name].concat(more));
            action(again, act);
            x.focus();
          }, GATHER_MS);
        },
        fail: function (title, again, act) {
          if (!over()) return;
          $('#dlNoteTitle').textContent = title;
          action(again, act);
          x.focus();
        }
      };
    }
    return { wait: wait };
  })();

  // off the live site (a preview), show where each ad unit sits instead of asking Google for one
  if (!LIVE) {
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
