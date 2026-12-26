/* Anthem Madness: the two singers side by side (/chiaki-chimera-vocal-generator/, build/voices.py).
   Each sample is three files that start together: CHIMERA, CHiAKi and the orchestra (build/voice-samples.mjs). They play at
   once on one audio clock and the buttons only move their volumes, so a switch is instant and stays on the same syllable.
   A sample's files are fetched when the reader comes near the player, not with the page. */
(function () {
  'use strict';
  /* a mouth of build/voice_art.py: `layout` names the outlines in the order of the numbers, [name, points, closed] */
  function mouthOf(svg, layout) {
    var parts = layout.map(function (l) { return { el: svg.querySelector('[data-part="' + l[0] + '"]'), n: l[1], end: l[2] ? 'Z' : '' }; });
    return function (v) {
      var i = 0;
      parts.forEach(function (p) {
        var d = '';
        for (var k = 0; k < p.n; k++, i += 2) d += (k ? 'L' : 'M') + v[i].toFixed(1) + ' ' + v[i + 1].toFixed(1);
        p.el.setAttribute('d', d + p.end);
      });
    };
  }
  function byNose(svg, on) { svg.classList.toggle('by-nose', on); svg.classList.toggle('by-mouth', !on); }

  /* the big mouth: a button turns it into the mouth of another sound */
  (function () {
    var fig = document.getElementById('vgMouth');
    if (!fig) return;
    var svg = fig.querySelector('svg'), data = JSON.parse(fig.querySelector('script').textContent), draw = mouthOf(svg, data.layout), now = data.to.ah, move = 0;
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, keys = [].slice.call(fig.querySelectorAll('[data-sound]'));
    fig.querySelector('.vg-keys').hidden = false;
    keys.forEach(function (b) {
      b.addEventListener('click', function () {
        var name = b.getAttribute('data-sound'), from = now, to = data.to[name], t0 = performance.now();
        keys.forEach(function (k) { k.setAttribute('aria-pressed', String(k === b)); });
        fig.querySelector('figcaption').textContent = data.say[name];
        byNose(svg, name === 'm');
        cancelAnimationFrame(move);
        (function step() {
          var u = still ? 1 : Math.min(1, Math.max(0, performance.now() - t0) / 320), s = u * u * (3 - 2 * u);
          now = to.map(function (x, i) { return from[i] + (x - from[i]) * s; });
          draw(now);
          if (u < 1) move = requestAnimationFrame(step);
        })();
      });
    });
  })();

  var card = document.getElementById('listen'), box = document.getElementById('vgPlayer');
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!card || !box) return;
  function $(s, el) { return (el || card).querySelector(s); }
  function all(s, el) { return Array.prototype.slice.call((el || card).querySelectorAll(s)); }
  var panels = {}, btn = $('.pl-play', box), seek = $('.pl-seek', box), cur = $('.pl-cur', box), dur = $('.pl-dur', box), say = $('.vg-say', box), band = $('.vg-band', box);
  all('.vg-panel').forEach(function (el) {
    var spans = all('[data-t]', el).map(function (s) { return { el: s, t: +s.getAttribute('data-t') }; });
    panels[el.getAttribute('data-song')] = { el: el, seconds: +el.getAttribute('data-seconds'), files: JSON.parse(el.getAttribute('data-files')), spans: spans, bytes: {}, sound: {} };
  });
  if (!AC) return;                    // the page without its player: the words and the texts
  box.hidden = false;

  var song = panels[$('.vg-song[aria-pressed="true"]').getAttribute('data-song')], who = 'chimera', withBand = false;
  var ctx = null, out = null, run = null, at = 0, turn = 0, raf = 0;     // run: {t0: the clock's time at the sample's start, gains, sources}

  /* CHIMERA's mouth on the sample, 25 pictures a second: 16 numbers each, times the 16 ways the mouth moves (shapes.json) */
  var live = document.getElementById('vgLive'), art = live && live.querySelector('svg'), shapes = null, drawLive = null;
  function got(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }); }
  function mouth(p) {                 // without it the player is what it was: words and sound
    if (!live) return;
    if (!shapes) shapes = got(live.getAttribute('data-shapes')).catch(function () { shapes = null; });
    if (!p.moves) p.moves = Promise.all([shapes, got(p.el.getAttribute('data-mouth'))]).then(function (r) {
      if (!r[0]) throw new Error('no shapes');
      p.mouth = r[1]; p.shapes = r[0];
      drawLive = drawLive || mouthOf(art, r[0].layout);
      live.classList.add('ready');
      if (p === song) speak(here());
    }).catch(function () { p.moves = null; });
  }
  function speak(t) {
    var m = song.mouth;
    if (!m || who !== 'chimera') return;
    var x = Math.min(m.at.length - 1, t * m.fps), i = Math.floor(x), j = Math.min(m.at.length - 1, i + 1), u = x - i, v = song.shapes.mean.slice();
    song.shapes.ways.forEach(function (way, k) {
      var c = (m.at[i][k] * (1 - u) + m.at[j][k] * u) / 999;
      for (var q = 0; q < v.length; q++) v[q] += c * way[q];
    });
    drawLive(v);
    byNose(art, !!m.nose[Math.round(x)]);
    art.style.setProperty('--loud', ((m.loud[i] * (1 - u) + m.loud[j] * u) / 9).toFixed(2));
  }

  function fmt(s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function here() { return run ? Math.max(0, Math.min(song.seconds, ctx.currentTime - run.t0)) : at; }
  function fetched(p, name) {
    if (!p.bytes[name]) p.bytes[name] = fetch(p.files[name]).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .catch(function (e) { delete p.bytes[name]; throw e; });
    return p.bytes[name];
  }
  function decoded(p, name) {
    if (!p.sound[name]) p.sound[name] = fetched(p, name).then(function (b) {
      return new Promise(function (ok, no) { ctx.decodeAudioData(b.slice(0), ok, no); });
    }).catch(function (e) { delete p.sound[name]; throw e; });
    return p.sound[name];
  }
  function warm() { mouth(song); ['chimera', 'chiaki'].forEach(function (n) { fetched(song, n).catch(function () {}); }); }
  function level(name) { return name === 'orchestra' ? (withBand ? 1 : 0) : name === who ? 1 : 0; }
  function mix() {
    if (!run) return;
    Object.keys(run.gains).forEach(function (n) { run.gains[n].gain.setTargetAtTime(level(n), ctx.currentTime, 0.02); });
  }
  function add(name, buffer) {        // a file joins at the place the others are at
    var src = ctx.createBufferSource(), gain = ctx.createGain(), when = Math.max(ctx.currentTime + 0.03, run.t0);
    src.buffer = buffer;
    gain.gain.value = level(name);
    src.connect(gain).connect(out);
    src.start(when, when - run.t0);
    run.gains[name] = gain; run.sources.push(src);
  }

  function show() {
    var t = here(), lit = null;
    cur.textContent = fmt(t); dur.textContent = fmt(song.seconds);
    seek.value = Math.round(t / song.seconds * 1000);
    seek.style.setProperty('--p', (t / song.seconds * 100) + '%');
    song.spans.forEach(function (s) { if (s.t <= t + 0.06 && (run || at)) lit = s.t; });
    speak(t);
    song.spans.forEach(function (s) { s.el.classList.toggle('on', s.t === lit); s.el.classList.toggle('sung', lit !== null && s.t < lit); });
  }
  function loop() {
    cancelAnimationFrame(raf);
    (function tick() {
      if (!run) return;
      if (ctx.currentTime - run.t0 >= song.seconds) { stop(); at = 0; show(); return; }
      show();
      raf = requestAnimationFrame(tick);
    })();
  }
  function face(on) { btn.classList.toggle('is-playing', on); btn.setAttribute('aria-label', on ? 'Pause' : 'Play'); }
  function stop() {
    turn++;
    if (run) { at = here(); run.sources.forEach(function (s) { try { s.stop(); } catch (e) {} }); }
    run = null;
    box.classList.remove('pl-wait');
    say.textContent = '';
    face(false);
  }
  function play() {
    if (!ctx) {
      ctx = new AC();
      out = ctx.createDynamicsCompressor();      // a limiter, as in score.js: the voice and the orchestra together
      out.threshold.value = -2; out.knee.value = 0; out.ratio.value = 20; out.attack.value = 0.002; out.release.value = 0.15;
      out.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume();     // inside the click: browsers start audio only on a gesture
    stop();
    mouth(song);
    var mine = turn, names = ['chimera', 'chiaki'].concat(withBand ? ['orchestra'] : []);
    face(true);
    box.classList.add('pl-wait');
    say.textContent = 'Loading…';
    Promise.all(names.map(function (n) { return decoded(song, n); })).then(function (b) {
      if (mine !== turn) return;
      box.classList.remove('pl-wait');
      say.textContent = '';
      if (at >= song.seconds - 0.1) at = 0;
      run = { t0: ctx.currentTime + 0.06 - at, gains: {}, sources: [] };
      names.forEach(function (n, i) { add(n, b[i]); });
      if (withBand) joinBand();
      loop();
    }, function () {
      if (mine !== turn) return;
      stop();
      say.textContent = 'The sample did not load. Press play to try again.';
    });
  }
  function joinBand() {               // turned on while the voices play
    var mine = turn, r = run;
    if (!r || r.gains.orchestra) { mix(); return; }
    decoded(song, 'orchestra').then(function (b) { if (mine === turn && run === r && !r.gains.orchestra) add('orchestra', b); }, function () {
      if (mine === turn) say.textContent = 'The orchestra did not load.';
    });
  }
  function jump(t) {
    var playing = btn.classList.contains('is-playing');
    stop();
    at = Math.max(0, Math.min(song.seconds - 0.05, t));
    if (playing) play(); else show();
  }

  function pressed(list, on) { list.forEach(function (b) { b.setAttribute('aria-pressed', b === on ? 'true' : 'false'); }); }
  btn.addEventListener('click', function () { if (btn.classList.contains('is-playing')) { stop(); show(); } else play(); });
  all('.vg-song').forEach(function (b, _i, list) {
    b.addEventListener('click', function () {
      var next = panels[b.getAttribute('data-song')], playing = btn.classList.contains('is-playing');
      if (next === song) return;
      stop();
      pressed(list, b);
      song.el.hidden = true; next.el.hidden = false;
      song = next; at = 0;
      show();
      mouth(song);
      if (playing) play(); else warm();
    });
  });
  all('.vg-singer', box).forEach(function (b, _i, list) {
    b.addEventListener('click', function () { who = b.getAttribute('data-who'); pressed(list, b); card.setAttribute('data-who', who); mix(); speak(here()); });
  });
  band.addEventListener('click', function () { withBand = !withBand; band.setAttribute('aria-pressed', String(withBand)); if (withBand) joinBand(); else mix(); });
  // a drag moves the sound once, when it ends; the words follow the thumb
  seek.addEventListener('input', function () { var p = btn.classList.contains('is-playing'); if (p) { stop(); seek.again = true; } at = seek.value / 1000 * song.seconds; show(); });
  seek.addEventListener('change', function () { if (seek.again) { seek.again = false; play(); } });
  Object.keys(panels).forEach(function (k) {
    panels[k].spans.forEach(function (s) { s.el.addEventListener('click', function () { jump(s.t - 0.05); }); });
  });
  card.addEventListener('pointerenter', warm, { once: true });
  card.addEventListener('focusin', warm, { once: true });
  card.setAttribute('data-who', who);
  show();
  if ('IntersectionObserver' in window) new IntersectionObserver(function (seen, o) { if (seen.some(function (x) { return x.isIntersecting; })) { o.disconnect(); mouth(song); } }).observe(card);
  else mouth(song);
})();
