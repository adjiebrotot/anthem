/* Anthem Madness score viewer, player and PDF.

   The score is drawn here, in the reader's browser, by Verovio (the version build.py engraves with) from the page's
   MEI file, laid out for the width of the screen. The player plays the orchestra MIDI in a SoundFont synth and lights
   up the notes it is playing: Verovio's timemap gives every note's start and end in beats, and the MIDI's tempo map
   (in the page, #amPlayer) turns the player's time into beats. Click a note to play from there.
   Vocal: a voice sings the melody and its words with the orchestra, and the score gets a Voice staff with the words (the
   melody page has them already). Two singers to choose from: the default, CHIMERA (vocal.js), and CHiAKi (chiaki.js), a
   much larger one: until it is ready, the orchestra plays with no vocal.
   Out of sight (another tab, the app in the background, the phone locked) the music plays on, with the system's own
   player on the lock screen: "in the background" below.
   PDF: the score again at A4, made into a file by pdf.js in a worker and saved as a download (the Saved dialog,
   site.js). Nothing is stored as PDF. */
(function () {
  'use strict';
  var VEROVIO = 'https://cdn.jsdelivr.net/npm/verovio@6.4.1/dist/verovio-toolkit-wasm.js';
  var body = document.body, me = document.currentScript;

  var ready = null;
  function verovioReady() {
    if (ready) return ready;
    ready = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = VEROVIO; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = function () {
        var m = window.verovio && window.verovio.module;
        if (!m) { reject(new Error('Verovio did not start')); return; }
        if (m.calledRun) { resolve(); return; }
        var prev = m.onRuntimeInitialized;
        m.onRuntimeInitialized = function () { if (prev) prev(); resolve(); };
      };
      s.onerror = function () { ready = null; reject(new Error('Verovio did not load')); };
      document.head.appendChild(s);
    });
    return ready;
  }
  var texts = {};
  function fetchText(url) {
    if (!texts[url]) texts[url] = fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ': ' + r.status);
      return r.text();
    }).catch(function (e) { delete texts[url]; throw e; });
    return texts[url];
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function el(tag, cls, html) { var x = document.createElement(tag); if (cls) x.className = cls; if (html) x.innerHTML = html; return x; }
  function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  /* ------------------------------------------------------------------ timeline: MIDI seconds <-> beats */
  var dataEl = document.getElementById('amPlayer');
  var data = dataEl ? JSON.parse(dataEl.textContent) : null;
  var tempo = data && data.tempo && data.tempo.length ? data.tempo : [[0, 0, 120]];
  function secToBeat(s) {
    var i = tempo.length - 1;
    while (i > 0 && tempo[i][1] > s) i--;
    return tempo[i][0] + (s - tempo[i][1]) * tempo[i][2] / 60;
  }
  function beatToSec(b) {
    var i = tempo.length - 1;
    while (i > 0 && tempo[i][0] > b) i--;
    return tempo[i][1] + (b - tempo[i][0]) * 60 / tempo[i][2];
  }

  /* ------------------------------------------------------------------ the score on screen */
  var view = document.getElementById('scoreView');
  var tk = null, events = [], noteBeat = {}, idx = -1, lastBeat = 0, on = {}, loadedSrc = '', layoutW = 0;
  var full = view && view.getAttribute('data-full') === '1';
  var zoomKey = 'am-zoom-' + (full ? 'full' : 'part');
  var zoom = parseFloat(store(zoomKey)) || 1;
  var cursor = el('div', 'score-cursor'), curSystem = null, follow = store('am-follow') !== '0', repeat = store('am-repeat') !== '0', namesW = 0, showCursor = false;
  var vocalOn = !!(data && data.vocal) && store('am-vocal') === '1', voice = null, voiceLoading = null, vocalMod = null;
  function vocalModule() {   // vocal.js: the voice and the Voice staff (loaded the first time Vocal is on)
    if (!vocalMod) vocalMod = import(data.vocalJs).catch(function (e) { vocalMod = null; throw e; });
    return vocalMod;
  }
  // who sings: '' (CHIMERA) or 'chiaki'. A tab that died while CHiAKi was starting had no memory for it: Vocal is off,
  // so that the page does not die again by itself
  var singer = data && data.chiaki && store('am-singer') === 'chiaki' ? 'chiaki' : '', chiakiMod = null, gaveUp = false;
  if (singer && store('am-chiaki-try') === '1') { vocalOn = false; gaveUp = true; store('am-vocal', '0'); store('am-chiaki-try', ''); }
  function chiakiModule() {
    if (!chiakiMod) chiakiMod = import(data.chiaki.js).catch(function (e) { chiakiMod = null; throw e; });
    return chiakiMod;
  }
  function restChiaki() {    // not wanted now: stop its download and its work (what is in the browser stays)
    if (chiakiMod && !(singer && vocalOn)) chiakiMod.then(function (m) { if (!(singer && vocalOn)) m.retire(); }, function () {});
  }
  var voiceTurn = 0;
  function dropVoice() {     // another singer, other words or Vocal off: the next ensureVoice() makes the new one
    voiceTurn++;
    if (voice) voice.close();
    voice = null; voiceLoading = null; chiakiOut = false;
    sayVoice('');
    restChiaki();
  }
  /* Lyrics: a song sung in more than one language (build/lyrics) has a melody file and a voice for each; the one
     picked (kept per song) is the Voice staff, the voice and, on the melody page, the score and its PDF */
  var langs = (data && data.langs) || [], langKey = langs.length ? 'am-lyrics-' + langs[0].voice : '';
  function fileOf(u) { return String(u || '').split('?')[0].split('/').pop(); }
  var onMelody = !!(view && langs.length && fileOf(view.getAttribute('data-src')) === fileOf(langs[0].voice));
  function langOf(code) {
    var L = langs[0];
    langs.forEach(function (x) { if (x.code === code) L = x; });
    return L;
  }
  function useLang(code) {
    var L = langOf(code), was = data.voice;
    if (!L || L.vocal === data.vocal) return false;
    data.voice = L.voice; data.vocal = L.vocal;
    dropVoice();
    if (onMelody) Array.prototype.forEach.call(document.querySelectorAll('button[data-pdf]'), function (b) {
      if (b.getAttribute('data-src') !== was) return;
      b.setAttribute('data-src', L.voice); b.setAttribute('data-pdf', L.pdf);
      b.setAttribute('data-print', JSON.stringify(L.print || {}));
      var s = b.querySelector('small');
      if (s) s.textContent = L.pages + (L.pages === 1 ? ' page' : ' pages');
    });
    return true;
  }
  if (langs.length) useLang(store(langKey) || '');

  // on screen the score is one continuous line of music that scrolls sideways (the page already has the title)
  // Burmese and Khmer letters reach far below their line: more room over the romanised words (build.py a4_pages())
  var tallWords = false;
  function screenOptions(w) {
    var base = full ? (w < 640 ? 24 : 30) : (w < 640 ? 34 : 42);
    var scale = Math.max(12, Math.round(base * zoom));
    return { pageWidth: 60000, pageHeight: 60000, scale: scale, adjustPageHeight: true, adjustPageWidth: true,
      lyricHeightFactor: tallWords ? 1.3 : 1, breaks: 'none', font: 'Leland', footer: 'none', header: 'none', svgViewBox: true,
      svgRemoveXlink: true, pageMarginTop: 50, pageMarginBottom: 40, pageMarginLeft: 50, pageMarginRight: 80,
      condense: 'none', lyricSize: 3.6, spacingLinear: !full && w < 640 ? 0.35 : 0.25 };   // room for the words on a phone
  }

  function status(msg, spin) {
    view.innerHTML = '';
    view.appendChild(el('div', 'score-status', (spin ? '<div class="spinner"></div>' : '') + '<span></span>'));
    view.querySelector('.score-status span').textContent = msg;
  }

  function draw() {
    var w = view.clientWidth;
    if (!tk || !w) return;
    layoutW = w;
    namesW = 0;
    tk.setOptions(screenOptions(w));
    tk.redoLayout();
    view.innerHTML = '<div class="score-page"><div class="score-scroll"><div class="score-inner">' + tk.renderToSVG(1) +
      '</div></div></div>';
    var svg = view.querySelector('.score-inner svg'), vb = svg && svg.viewBox && svg.viewBox.baseVal;
    if (vb && vb.width) { svg.setAttribute('width', vb.width); svg.setAttribute('height', vb.height); }   // 1 unit = 1 px
    view.setAttribute('aria-busy', 'false');
    curSystem = null;
    pinNames();
    findBars();
    Object.keys(on).forEach(function (id) { var e = document.getElementById(id); if (e) e.classList.add('playing'); });
    placeCursor(true);
  }

  /* the instrument names (and the brackets joining the staves) stay at the left edge while the music scrolls: a copy
     of the start of the line, cut off where the staff lines begin, laid over the scrolling score */
  function pinNames() {
    var page = view.querySelector('.score-page'), scroll = page && page.querySelector('.score-scroll');
    var svg = scroll && scroll.querySelector('svg');
    if (!svg || !svg.querySelector('.label')) return;
    var left = scroll.querySelector('.score-inner').getBoundingClientRect().left, x = Infinity;
    var m = svg.querySelector('g.measure');
    Array.prototype.forEach.call(m ? m.querySelectorAll('g.staff') : [], function (st) {
      Array.prototype.forEach.call(st.children, function (c) {
        if (c.tagName.toLowerCase() === 'path') x = Math.min(x, c.getBoundingClientRect().left);
      });
    });
    if (x === Infinity) return;
    var w = Math.round(x - left);
    if (w < 8 || w > scroll.clientWidth * 0.6) return;
    var names = el('div', 'score-names');
    names.setAttribute('aria-hidden', 'true');
    names.style.width = w + 'px';
    names.style.height = Math.ceil(svg.getBoundingClientRect().height) + 'px';
    names.appendChild(withoutBars(svg));
    page.appendChild(names);
    namesW = w;
    function edge() { page.classList.toggle('is-scrolled', scroll.scrollLeft > 2); }
    scroll.addEventListener('scroll', edge, { passive: true });
    edge();
  }
  function withoutBars(n) {   // a copy with no ids and none of the music (it would double what the browser has to draw)
    var c = n.cloneNode(false);
    if (c.removeAttribute) c.removeAttribute('id');
    Array.prototype.forEach.call(n.childNodes, function (k) {
      if (!(k.classList && k.classList.contains('measure'))) c.appendChild(withoutBars(k));
    });
    return c;
  }

  /* Only the measures around the part of the line in view are in the drawing, the rest are switched off. Lighting one
     note makes the browser lay out, paint and layer everything that is in the SVG again: with all of a big score there
     (PLA March: 80,000 elements) that took longer than the notes last, and the cursor fell behind the music. */
  var bars = [], barsX = 0, barNow = null;
  function findBars() {
    var scroll = view.querySelector('.score-scroll');
    bars = []; barNow = null;
    if (!scroll) return;
    var left = scroll.querySelector('.score-inner').getBoundingClientRect().left;
    Array.prototype.forEach.call(scroll.querySelectorAll('g.measure'), function (m) {
      var r = m.getBoundingClientRect();     // with its slurs and ties, which may reach into the next measures
      bars.push({ el: m, from: r.left - left, to: r.right - left, off: false });
    });
    scroll.addEventListener('scroll', function () {
      if (Math.abs(scroll.scrollLeft - barsX) > scroll.clientWidth / 8) showBars(scroll);
    }, { passive: true });
    showBars(scroll);
  }
  function showBars(scroll) {
    var w = scroll.clientWidth, x = barsX = scroll.scrollLeft;
    bars.forEach(function (b) {
      var off = b.el !== barNow && (b.to < x - w || b.from > x + 2 * w);
      if (off !== b.off) { b.off = off; b.el.style.display = off ? 'none' : ''; }
    });
  }

  // the page's MEI, or with the voice on, the same with the Voice staff and its words (not on the melody page: it is that)
  function scoreText(src) {
    if (!vocalOn || !data.voice || src === data.voice) return fetchText(src);
    return Promise.all([fetchText(src), fetchText(data.voice), vocalModule()]).then(function (r) {
      return r[2].withVoice(r[0], r[1], true);
    }, function () { return fetchText(src); });
  }
  var loadToken = 0;
  function load(src) {
    loadedSrc = src;
    var token = ++loadToken;
    view.setAttribute('aria-busy', 'true');
    if (!tk) status('Loading the score…', true);
    return Promise.all([verovioReady(), scoreText(src)]).then(function (r) {
      if (src !== loadedSrc || token !== loadToken) return;
      if (!tk) tk = new window.verovio.toolkit();
      tallWords = /[\u1000-\u109f\u1780-\u17ff]/.test(r[1]);
      tk.setOptions(screenOptions(view.clientWidth || 800));
      if (!tk.loadData(r[1])) throw new Error('the score could not be read');
      events = tk.renderToTimemap({ includeMeasures: true, includeRests: false }) || [];
      noteBeat = {};
      events.forEach(function (e) { (e.on || []).forEach(function (id) { noteBeat[id] = e.qstamp; }); });
      clearAll();
      draw();
      seekTo(lastBeat, true);
    }).catch(function (e) {
      if (src !== loadedSrc || token !== loadToken) return;
      status('The score could not be drawn here (' + e.message + '). The MIDI downloads still work.', false);
    });
  }

  /* highlight: walk the timemap to the beat being played */
  function clearAll() {
    Object.keys(on).forEach(function (id) { var e = document.getElementById(id); if (e) e.classList.remove('playing'); });
    on = {}; idx = -1;
  }
  function setNote(id, yes) {
    if (yes) on[id] = 1; else delete on[id];
    var e = document.getElementById(id);
    if (e) e.classList.toggle('playing', yes);
  }
  function seekTo(beat, quiet) {
    if (beat < lastBeat - 1e-6) clearAll();
    lastBeat = beat;
    var moved = false;
    while (idx + 1 < events.length && events[idx + 1].qstamp <= beat + 1e-4) {
      idx++;
      var ev = events[idx];
      (ev.off || []).forEach(function (id) { setNote(id, false); });
      (ev.on || []).forEach(function (id) { setNote(id, true); });
      if ((ev.on && ev.on.length) || ev.measureOn) moved = true;
    }
    if (moved || quiet) placeCursor(quiet);
  }
  function lastIndex(test) { for (var i = idx; i >= 0; i--) if (test(events[i])) return i; return -1; }
  function cursorNote() {     // the latest onset at or before the beat
    for (var i = idx; i >= 0; i--) if (events[i].on && events[i].on.length) {
      for (var k = 0; k < events[i].on.length; k++) { var e = document.getElementById(events[i].on[k]); if (e) return e; }
    }
    return null;
  }
  function placeCursor(quiet) {
    // while the part rests (a new measure began after its last note ended), the cursor covers that measure
    var mi = lastIndex(function (e) { return !!e.measureOn; }), ni = lastIndex(function (e) { return e.on && e.on.length; });
    var resting = mi > ni && !Object.keys(on).length;
    var note = idx >= 0 ? (resting ? document.getElementById(events[mi].measureOn) : cursorNote()) : null;
    cursor.classList.toggle('is-measure', !!(note && resting));
    if (!note) { cursor.style.display = 'none'; return; }
    var sys = note.closest('.system'), page = note.closest('.score-inner'), meas = resting ? note : note.closest('.measure');
    if (!sys || !page) return;
    if (meas && meas !== barNow) { barNow = meas; showBars(page.parentNode); }    // the measure being played is always there to be measured
    // the cursor spans the staves of the system (not the tempo marks and titles above them)
    var staves = (meas || sys).querySelectorAll('g.staff'), top = Infinity, bottom = -Infinity;
    Array.prototype.forEach.call(staves, function (st) {
      var l = st.querySelector('path, rect') ? st.getBoundingClientRect() : null;
      if (l && l.height) { top = Math.min(top, l.top); bottom = Math.max(bottom, l.bottom); }
    });
    var sr = sys.getBoundingClientRect();
    if (top === Infinity) { top = sr.top; bottom = sr.bottom; }
    var head = resting ? (note.querySelector('.staff') || note) : (note.querySelector('.notehead') || note);
    var hr = head.getBoundingClientRect(), pr = page.getBoundingClientRect();
    if (cursor.parentNode !== page) page.appendChild(cursor);
    cursor.style.display = 'block';
    // on a layer of its own (site.css), moved by whole pixels: drawn into the score's layer, the band left a line behind
    var w = resting ? Math.max(18, Math.round(hr.width - 6)) : 18, y = Math.round(top - pr.top - 4);
    cursor.style.width = w + 'px';
    cursor.style.height = Math.round(bottom - top + 8) + 'px';
    cursor.style.transform = 'translate(' + Math.round(hr.left - pr.left + (hr.width - w) / 2) + 'px,' + y + 'px)';
    if (follow && (playing() || showCursor)) keepInLine(page.parentNode, hr.left + hr.width / 2);
    showCursor = false;
    // Follow scrolls the score's own line sideways only: the page's vertical scroll stays with the reader
    curSystem = sys;
  }
  // sideways: the notes being played stay in the left part of the line, clear of the pinned names
  var lastSide = 0;
  function keepInLine(scroll, x) {
    if (!scroll) return;
    var r = scroll.getBoundingClientRect(), from = r.left + namesW + 24, to = r.left + scroll.clientWidth * 0.75;
    if (x >= from && x <= to) return;
    var now = Date.now();
    if (now - lastSide < 300) return;
    lastSide = now;
    var target = scroll.scrollLeft + x - (r.left + namesW + (scroll.clientWidth - namesW) * 0.2);
    scroll.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------ player
     The orchestra MIDI (the file the orchestra app plays) in spessasynth, a SoundFont synth in an AudioWorklet, with
     the app's SoundFont (Pawchestra: VSCO 2 CE and VCSL over GeneralUser GS), one file per instrument
     (build/synth.mjs): the page loads only the instruments its MIDI plays, on the first press of play. */
  var VENDOR = '/assets/js/vendor/';
  var seq = null, synthRef = null, ctx = null, loading = null, raf = 0, wantPlay = false, pendingSec = 0, moved = false, rate = 1, bus = null, master = null, waiting = false;
  var vvol = parseFloat(store('am-vocal-vol'));     // the voice's volume slider, 0 to 1 (0.5: vocal.js VOICE_DB)
  if (!(vvol >= 0 && vvol <= 1)) vvol = 0.5;
  var mix = 'all', partChannel = view && view.hasAttribute('data-channel') ? +view.getAttribute('data-channel') : -1;
  // instrument pages: the full orchestra, the part alone, or the orchestra without it (to play along)
  function applyMix() {
    if (!synthRef || partChannel < 0) return;
    synthRef.midiChannels.forEach(function (ch, i) {
      var muted = mix === 'solo' ? i !== partChannel : mix === 'minus' ? i === partChannel : false;
      if (ch.systemParameters.isMuted !== muted) ch.setSystemParameter('isMuted', muted);
    });
  }
  var bar = document.getElementById('player');
  var btn = bar && bar.querySelector('.pl-play'), seek = bar && bar.querySelector('.pl-seek');
  var cur = bar && bar.querySelector('.pl-cur'), dur = bar && bar.querySelector('.pl-dur');
  var title = bar && bar.querySelector('.pl-title'), titleText = title ? title.textContent : '';
  var total = data ? data.length || 0 : 0;
  function playing() { return !!(seq && !seq.paused); }
  /* Where the music is: the one clock of the lit notes, the cursor, the seek bar and the voice. The sequencer plays in its
     worklet from the moment our play, jump or speed change reaches it, so this clock is anchored at those moments (vpos)
     and runs on the audio clock. Never read spessasynth's clocks on this side (seq.currentTime,
     seq.currentHighResolutionTime): they are set from reports the synth sends, taken for the present when they are read,
     and a page busy drawing a big score reads them late, so the cursor fell half a second behind the music. */
  var vpos = null;
  function now() { return vpos && ctx ? vpos.sec + (ctx.currentTime - vpos.at) * vpos.rate : pendingSec; }
  function anchor(sec) {
    vpos = ctx ? { sec: sec, at: ctx.currentTime, rate: rate } : null;
    if (voice && vocalOn) voice.play(sec, rate);
  }
  /* The check on that clock: once a second the synth says where the sequencer is, with the synth's own time at that
     moment. How far that time stands from the audio clock is the smallest difference seen lately (every message has it, 30
     a second, and the quickest one arrives at once), so a report read late still says where the music was when it was
     made. The two agree within a few ms; when they do not, the synth is right. */
  var apart = [Infinity, Infinity], apartAt = 0, fed = 0;
  function listen(list) {
    var t = ctx.currentTime;
    if (t - apartAt > 5) { apart = [apart[1], Infinity]; apartAt = t; }
    list.forEach(function (m) { if (typeof m.currentTime === 'number') apart[1] = Math.min(apart[1], t - m.currentTime); });
    list.forEach(function (m) {
      if (m.type !== 'sequencerReturn' || m.data.type !== 'sync' || !vpos || !playing()) return;
      var made = m.currentTime + Math.min(apart[0], apart[1]);
      if (made < vpos.at + 0.1) return;          // from before the last play, jump or speed change
      var off = m.data.data - (vpos.sec + (made - vpos.at) * vpos.rate);
      if (Math.abs(off) > 0.08) anchor(now() + off);
    });
    // a page out of sight draws nothing (loop) and its timers are slowed down, these messages are not: they keep the voice fed
    if (document.hidden && voice && vocalOn && vpos && playing() && Math.abs(t - fed) > 0.25) { fed = t; voice.tick(); }
  }
  function fetchBuf(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ': ' + r.status); return r.arrayBuffer(); });
  }
  // the line over the seek bar: what is loading, else how CHiAKi is coming along, else what plays (with CHiAKi's credit)
  var msgNow = '', msgVoice = '', msgTimer = 0, chiakiOut = false;     // chiakiOut: it could not sing here, there is no vocal
  function sayAll() {
    if (title) title.textContent = msgNow || msgVoice || titleText + (singer && vocalOn && !chiakiOut ? ', vocal: CHiAKi (DiffSinger)' : '');
  }
  function say(msg) { msgNow = msg || ''; sayAll(); }
  function sayVoice(msg, brief) {
    msgVoice = msg || ''; clearTimeout(msgTimer);
    if (brief) { chiakiOut = true; msgTimer = setTimeout(function () { sayVoice(''); }, 9000); }
    sayAll();
  }
  function audio() {      // once: a second try after a failed load goes on with it
    var AC = window.AudioContext || window.webkitAudioContext;
    if (ctx || !AC || !window.AudioWorkletNode) return ctx;
    // iPhone: a page that says it is a player goes on playing in the background (and with the ring switch off)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    ctx = new AC();
    ctx.addEventListener('statechange', function () {     // "in the background" below
      if (ctx.state === 'running') { if (cut) start(); }
      else if (playing()) setTimeout(silenced, 1000);
    });
    // the orchestra app's level: the piece's gain to -16 LUFS (build.py, measured by build/synth.mjs), then a limiter
    bus = ctx.createGain(); master = ctx.createDynamicsCompressor();
    bus.gain.value = Math.pow(10, (data.gain || 0) / 20);
    master.threshold.value = -2; master.knee.value = 0; master.ratio.value = 20;
    master.attack.value = 0.002; master.release.value = 0.15;
    bus.connect(master); master.connect(ctx.destination);
    return ctx;
  }
  function ensureSynth() {
    if (loading) return loading;
    if (!audio()) return Promise.reject(new Error('this browser cannot play it'));
    var files = data.sf || [], done = 0;
    say('Loading the orchestra…');
    function count(p) { return p.then(function (b) { done++; say('Loading the orchestra… ' + done + ' of ' + (files.length + 1)); return b; }); }
    loading = Promise.all([
      ctx.audioWorklet.addModule(VENDOR + 'spessasynth_processor.min.js'),
      import(VENDOR + 'spessasynth.js'),
      count(fetchBuf(data.midi))
    ].concat(files.map(function (f) { return count(fetchBuf(f)); }))).then(function (r) {
      var lib = r[1], midi = r[2], banks = r.slice(3);
      var synth = new lib.WorkletSynthesizer(ctx);
      synth.connect(bus);
      // spessasynth reports a new channel's default settings before the channel itself (the orchestra MIDIs open a
      // second port, channels 17 to 32): skip those reports, the channel starts with the defaults anyway
      var receive = synth.receiveEventCallback;
      synth.receiveEventCallback = function (ev) {
        var ch = ev && ev.data && ev.data.channel;
        if (typeof ch === 'number' && !this.midiChannels[ch]) return;
        return receive.call(this, ev);
      };
      var read = synth.handleMessages;
      synth.handleMessages = function (list) { listen(list); return read.call(this, list); };
      return Promise.resolve(synth.isReady).then(function () {
        return banks.reduce(function (p, b, i) {
          return p.then(function () { return synth.soundBankManager.addSoundBank(b, 'am' + i); });
        }, Promise.resolve());
      }).then(function () {
        seq = new lib.Sequencer(synth, { skipToFirstNoteOn: false });
        seq.loopCount = 0;
        seq.playbackRate = rate;
        return new Promise(function (resolve) {
          seq.eventHandler.addEvent('songChange', 'am', function () { resolve(); });
          seq.eventHandler.addEvent('songEnded', 'am', ended);
          seq.loadNewSongList([{ binary: midi, fileName: 'anthem.mid' }]);
        });
      }).then(function () {
        synthRef = synth;
        applyMix();
        if (seq.duration) total = seq.duration;
        seq.currentTime = pendingSec;
        say('');
      });
    }).catch(function (e) {
      loading = null;
      bar.classList.add('pl-error');
      say('The orchestra could not play here (' + e.message + ')');
      setBtn(false);
      throw e;
    });
    return loading;
  }
  /* Reading the samples holds the audio thread for a moment, and the browser then plays the lost time in a rush: the
     music would race through its first notes. Start when the audio clock goes at its normal pace again. */
  function settled() {
    return new Promise(function (resolve) {
      var t0 = performance.now(), w = t0, a = ctx.currentTime, calm = 0;
      (function look() {
        if (ctx.state !== 'running') { resolve(); return; }
        setTimeout(function () {
          var n = performance.now(), c = ctx.currentTime, pace = (c - a) * 1000 / (n - w);
          w = n; a = c;
          calm = pace > 0.75 && pace < 1.25 ? calm + 1 : 0;
          if (calm > 1 || n - t0 > 2500) resolve(); else look();
        }, 100);
      })();
    });
  }
  /* everything that plays is there before the first note: the orchestra and, with Vocal on, the voice */
  function allReady() {
    var orchestra = ensureSynth();
    if (vocalOn && ctx) ensureVoice().catch(function () {});     // at the same time
    return orchestra.then(function () {
      if (!vocalOn || voice) return;
      say('Loading the voice…');
      return ensureVoice().then(function () { say(''); }, function () {});
    }).then(settled);
  }
  /* ------------------------------ in the background
     A phone stops the sound of a page it cannot see, unless the page is a player to it, and only a media element makes it
     one (Web Audio, all our sound, does not count: Android's Chrome then has no notification and is put to sleep). So
     while the orchestra plays, an <audio> element plays along: a hum of 20 Hz at -66 dB, 20 seconds in a loop, which
     nobody hears. Total silence would not do for Firefox, nor less than 5 seconds for Chrome and Safari. With it come the
     lock screen's name, flag, buttons and seek bar (navigator.mediaSession), and the system's say: it pauses that element
     for a call, another player or an unplugged headphone, and the orchestra follows. */
  var hum = null, held = false, cut = false, restTimer = 0, sys = navigator.mediaSession || null, shown = false;
  function humFile() {
    var rate = 8000, n = rate * 20, v = new DataView(new ArrayBuffer(44 + n * 2));
    function text(at, s) { for (var i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); }
    text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(16 * Math.sin(2 * Math.PI * 20 * i / rate)), true);
    return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
  }
  function hold(yes) {       // first called inside the click: a browser lets the element play from then on
    held = yes;
    if (!yes) { if (hum && !hum.paused) hum.pause(); return; }
    if (!hum) {
      hum = document.createElement('audio');
      hum.loop = true; hum.disableRemotePlayback = true; hum.src = humFile();
      // not our doing: the system stopped it, or lets it go on
      hum.addEventListener('pause', function () { if (held && hum.paused && playing()) pause(); });
      hum.addEventListener('play', function () { if (!held && !hum.paused && synthRef && !playing()) start(); });
      body.appendChild(hum);
    }
    if (hum.paused) { var p = hum.play(); if (p) p.catch(function () {}); }
  }
  /* The sound was cut off under us. 'suspended': the pause button of the lock screen reached the audio itself. Else the
     system took it (a call, or an iPhone that does not know audioSession, in the background): go on when it is given back */
  function silenced() {
    if (!playing() || ctx.state === 'running') return;
    var taken = ctx.state !== 'suspended';
    pause(); cut = taken;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !ctx) return;
    if (cut) { ctx.resume().catch(function () {}); return; }
    if (!playing()) return;
    // back on an iPhone the audio may say that it runs and stand still: off and on again starts it
    var at = ctx.currentTime;
    setTimeout(function () {
      if (playing() && ctx.currentTime === at) ctx.suspend().then(function () { return ctx.resume(); }).catch(function () {});
    }, 700);
  });
  /* what the system shows: "La Marseillaise", "National Anthem of France" and the flag */
  function present() {
    if (!sys || shown) return;
    shown = true;
    function on(name, f) { try { sys.setActionHandler(name, f); } catch (e) {} }     // each browser knows its own few
    on('play', function () { if (!playing() && !(waiting && wantPlay)) toggle(); });
    on('pause', function () { if (playing() || (waiting && wantPlay)) toggle(); });
    on('seekto', function (d) { jump(d.seekTime); });
    on('seekbackward', function (d) { jump(now() - (d.seekOffset || 10)); });
    on('seekforward', function (d) { jump(now() + (d.seekOffset || 10)); });
    if (!window.MediaMetadata) return;
    var h1 = document.querySelector('h1'), flag = document.querySelector('main .flag, .flag');
    function card(src, size) {
      sys.metadata = new window.MediaMetadata({ title: (h1 ? h1.textContent : document.title).split(': ')[0], album: 'Anthem Madness',
        artist: document.title.split(/ \| |: /).pop().replace(/ \([^)]*\)$/, ''), artwork: [{ src: src, sizes: size + 'x' + size, type: 'image/png' }] });
    }
    card('/assets/img/anthem-madness-square.png', 1024);
    if (flag) fetchText(flag.getAttribute('src')).then(function (svg) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas'), g = c.getContext('2d');
        c.width = c.height = 512;
        g.fillStyle = '#0F1728'; g.fillRect(0, 0, 512, 512);
        g.drawImage(img, 48, 100, 416, 312);
        card(c.toDataURL('image/png'), 512);
      };
      img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace(/<svg /, '<svg width="640" height="480" '));     // Firefox draws none without a size
    }).catch(function () {});
  }
  function tell(state) {
    if (!sys) return;
    if (state) sys.playbackState = state;
    try { sys.setPositionState({ duration: total, playbackRate: rate, position: Math.max(0, Math.min(now(), total)) }); } catch (e) {}
  }
  function rest() {          // paused: once the last notes have rung out the audio sleeps, and the lock screen's Play comes to us
    hold(false);
    tell('paused');
    clearTimeout(restTimer);
    restTimer = setTimeout(function () { if (ctx && !playing() && !waiting && ctx.state === 'running') ctx.suspend().catch(function () {}); }, 3000);
  }
  function ended() {
    if (voice) voice.stop();
    vpos = null;
    if (repeat && seq) {    // play again from the top (the Repeat button turns this off)
      clearAll(); lastBeat = 0; pendingSec = 0; curSystem = null; moved = true;
      setTimeout(function () { if (seq) start(); }, 50);
      return;
    }
    setBtn(false); clearAll(); lastBeat = 0; pendingSec = 0; cursor.style.display = 'none'; ui(0); rest(); }
  function setBtn(p) {
    if (!btn) return;
    btn.classList.toggle('is-playing', p);
    btn.setAttribute('aria-label', p ? 'Pause' : 'Play');
  }
  function ui(t) {
    if (cur) cur.textContent = fmt(t);
    if (dur) dur.textContent = fmt(total);
    if (seek && total) { seek.value = Math.round(t / total * 1000); seek.style.setProperty('--p', (t / total * 100) + '%'); }
  }
  function loop() {
    cancelAnimationFrame(raf);
    (function tick() {
      if (!seq) return;
      var t = now();
      seekTo(secToBeat(t));
      ui(t);
      if (voice && vocalOn && playing() && vpos) voice.tick();
      if (playing()) raf = requestAnimationFrame(tick);
      else setBtn(false);
    })();
  }
  function jump(sec) {
    sec = Math.max(0, Math.min(sec, (total || 1e9) - 0.05));
    pendingSec = sec;
    if (seq) seq.currentTime = sec;
    if (playing()) anchor(sec); else moved = true;
    curSystem = null;
    showCursor = true;
    seekTo(secToBeat(sec), !playing());
    ui(sec);
    if (shown) tell();
  }
  function start() {
    clearTimeout(restTimer); cut = false;
    ctx.resume().catch(function () {});      // always: it may be on its way to sleep (rest)
    hold(true);
    seq.play();
    // told to jump while it is paused, spessasynth lands on the next MIDI event and plays ahead of us: say it again
    if (moved) { seq.currentTime = pendingSec; moved = false; }
    anchor(pendingSec);
    setBtn(true);
    tell('playing');
    loop();
    if (vocalOn && !voice) sing();
  }
  function pause() {
    var at = now();
    seq.pause(); setBtn(false); pendingSec = at; vpos = null; cut = false;
    if (voice) voice.stop();
    rest();
  }
  /* the voice: loaded with the orchestra when Vocal is on, or when the reader turns it on. CHiAKi is ready at once when this
     song was sung here before; else the orchestra plays without a voice until it is (chiaki.js). CHIMERA never sings for it */
  function makeVoice() {
    var words = data.vocal, turn = voiceTurn;
    function tell(msg, brief) { if (turn === voiceTurn) sayVoice(msg, brief); }
    if (!singer) {
      return vocalModule().then(function (m) {
        return m.createVoice({ ctx: ctx, out: master, volume: vvol, wasm: data.vocalWasm, worklet: data.vocalWorklet, data: words,
          secToBeat: secToBeat, beatToSec: beatToSec });
      });
    }
    chiakiOut = false;
    return Promise.all([vocalModule(), chiakiModule()]).then(function (r) {
      return r[1].createVoice({ ctx: ctx, out: master, volume: vvol, worklet: data.vocalWorklet, worker: data.chiaki.worker, words: data.chiaki.words,
        manifest: data.chiaki.manifest, data: words, beatToSec: beatToSec, phrasesOf: r[0].phrasesOf,
        at: function () { return now(); }, rate: function () { return rate; }, tell: tell });
    }).catch(function (e) {
      tell('CHiAKi could not sing here (' + e.message + '), so there is no vocal', true);
      throw e;
    });
  }
  function ensureVoice() {
    if (voiceLoading) return voiceLoading;
    var said = false, mine;
    if (!voice && playing()) { say('Loading the voice…'); said = true; }
    mine = voiceLoading = makeVoice().then(function (v) {
      if (voiceLoading !== mine) {      // another language or singer was picked meanwhile, or none
        v.close();
        restChiaki();
        return vocalOn ? ensureVoice() : null;
      }
      voice = v; if (said) say('');
      return v;
    }, function (e) {
      if (voiceLoading !== mine) return vocalOn ? ensureVoice() : null;
      voiceLoading = null;
      if (singer) say('');       // makeVoice() has said why
      else {
        say('The voice could not sing here (' + e.message + ')');
        setTimeout(function () { say(''); }, 4000);
      }
      throw e;
    });
    return voiceLoading;
  }
  function sing() {
    if (!ctx || !master) return;
    ensureVoice().then(function (v) { if (vocalOn && playing() && vpos) v.play(now(), rate); }, function () {});
  }
  function toggle() {
    if (waiting) { wantPlay = !wantPlay; setBtn(wantPlay); hold(wantPlay); return; }
    if (playing()) { pause(); return; }
    cut = false; hold(true); present();
    try { if (window.gtag && !toggle.sent) { toggle.sent = 1; window.gtag('event', 'play_score', { page_path: location.pathname }); } } catch (e) {}
    if (synthRef && (voice || !vocalOn)) { start(); return; }
    wantPlay = waiting = true;
    setBtn(true);
    bar.classList.add('pl-wait');
    function done() { waiting = false; bar.classList.remove('pl-wait'); }
    allReady().then(function () { done(); if (wantPlay) start(); else rest(); }, function () { done(); rest(); });
    if (ctx) { clearTimeout(restTimer); ctx.resume().catch(function () {}); }   // inside the click: browsers start audio only on a gesture
  }

  if (bar && data && data.midi) {
    bar.hidden = false;
    ui(0);
    sayAll();
    if (gaveUp && data.vocal) sayVoice('CHiAKi did not get started last time, so Vocal is off', true);
    btn.addEventListener('click', toggle);
    seek.addEventListener('input', function () { jump(seek.value / 1000 * total); });
    var sp = bar.querySelector('.pl-speed');
    if (sp) sp.addEventListener('change', function () {
      rate = parseFloat(sp.value) || 1;
      var at = now();
      if (seq) seq.playbackRate = rate;
      if (playing()) anchor(at);
      if (shown) tell();
    });
    var mx = bar.querySelector('.pl-mix');
    if (mx) mx.addEventListener('change', function () { mix = mx.value; applyMix(); });
    var fb = bar.querySelector('.pl-follow');
    if (fb) {
      fb.setAttribute('aria-pressed', follow ? 'true' : 'false');
      fb.addEventListener('click', function () {
        follow = !follow; store('am-follow', follow ? '1' : '0');
        fb.setAttribute('aria-pressed', follow ? 'true' : 'false');
        if (follow) { curSystem = null; placeCursor(false); }
      });
    }
    var rb = bar.querySelector('.pl-repeat');
    if (rb) {
      rb.setAttribute('aria-pressed', repeat ? 'true' : 'false');
      rb.addEventListener('click', function () {
        repeat = !repeat; store('am-repeat', repeat ? '1' : '0');
        rb.setAttribute('aria-pressed', repeat ? 'true' : 'false');
      });
    }
    var vb = bar.querySelector('.pl-vocal'), vv = bar.querySelector('.pl-vvol'), vs = bar.querySelector('.pl-singer');
    if (vs && data.chiaki) {     // who sings, shown while Vocal is on
      vs.value = singer;
      vs.hidden = !vocalOn;
      if (store('am-chiaki') === data.chiaki.v) vs.querySelector('[value="chiaki"]').textContent = 'CHiAKi';     // it is in this browser: no download
      vs.addEventListener('change', function () {
        singer = vs.value; store('am-singer', singer);
        dropVoice();
        if (vocalOn && (singer ? audio() : ctx)) sing();       // CHiAKi gets ready from now on, not from Play
      });
    }
    if (vv) {     // the voice's volume, shown while Vocal is on
      vv.value = Math.round(vvol * 100);
      vv.style.setProperty('--p', vv.value + '%');
      vv.hidden = !vocalOn;
      vv.addEventListener('input', function () {
        vvol = vv.value / 100; store('am-vocal-vol', String(vvol));
        vv.style.setProperty('--p', vv.value + '%');
        if (voice) voice.setVolume(vvol);
      });
    }
    if (vb && !data.vocal) { vb.hidden = true; if (vv) vv.hidden = true; if (vs) vs.hidden = true; }
    else if (vb) {
      vb.setAttribute('aria-pressed', vocalOn ? 'true' : 'false');
      vb.addEventListener('click', function () {
        vocalOn = !vocalOn; store('am-vocal', vocalOn ? '1' : '0');
        if (vv) vv.hidden = !vocalOn;
        if (vs) vs.hidden = !vocalOn;
        vb.setAttribute('aria-pressed', vocalOn ? 'true' : 'false');
        sayAll();
        if (vocalOn) { if ((seq && playing()) || (singer && audio())) sing(); }
        else if (singer) dropVoice();
        else if (voice) voice.stop();
        if (view && loadedSrc && data.voice && loadedSrc !== data.voice) load(loadedSrc);   // the Voice staff on or off
      });
    }
    document.addEventListener('keydown', function (e) {
      var t = e.target, tag = t && t.tagName;
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(tag || '') || (t && t.isContentEditable)) return;
      if (!view || !view.getBoundingClientRect || view.getBoundingClientRect().bottom < 0) return;
      e.preventDefault(); toggle();
    });
    if (view) view.addEventListener('click', function (e) {    // a note (or the nearest one to the click): play from there
      var n = noteAt(e);
      if (!n) return;
      jump(beatToSec(noteBeat[n.id]) + 0.001);
      if (!playing() && !(waiting && wantPlay)) toggle();
    });
  }
  function noteAt(e) {
    var n = e.target.closest && e.target.closest('g.note');
    if (n && noteBeat[n.id] !== undefined) return n;
    var page = e.target.closest && e.target.closest('.score-page');
    if (!page) return null;
    var best = null, bd = 30 * 30;
    Array.prototype.forEach.call(page.querySelectorAll('g.note'), function (x) {
      if (noteBeat[x.id] === undefined || !x.getClientRects().length) return;     // none: in a measure switched off (showBars)
      var h = (x.querySelector('.notehead') || x).getBoundingClientRect();
      var dx = e.clientX - (h.left + h.width / 2), dy = e.clientY - (h.top + h.height / 2), d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = x; }
    });
    return best;
  }
  if (bar) Array.prototype.forEach.call(bar.querySelectorAll('[data-zoom]'), function (z) {
    z.addEventListener('click', function () {
      zoom = Math.max(0.6, Math.min(2.2, zoom * (z.getAttribute('data-zoom') === '+' ? 1.15 : 1 / 1.15)));
      store(zoomKey, zoom.toFixed(3));
      draw();
    });
  });

  /* ------------------------------------------------------------------ parts (Violins I, Violins II ...) */
  var tabs = document.querySelectorAll('.part-tab');
  function show(key, push) {
    var src = '';
    Array.prototype.forEach.call(tabs, function (b) {
      var yes = b.getAttribute('data-part') === key;
      b.classList.toggle('active', yes);
      b.setAttribute('aria-selected', yes ? 'true' : 'false');
      if (yes) {
        src = b.getAttribute('data-src');
        if (b.hasAttribute('data-channel')) { partChannel = +b.getAttribute('data-channel'); applyMix(); }
      }
    });
    Array.prototype.forEach.call(document.querySelectorAll('.part-note[data-part]'), function (p) {
      p.hidden = p.getAttribute('data-part') !== key;
    });
    Array.prototype.forEach.call(document.querySelectorAll('.dl-row[data-part]'), function (r) {
      r.classList.toggle('active', r.getAttribute('data-part') === key);
    });
    if (push && history.replaceState) history.replaceState(null, '', '#' + key);
    if (src && src !== loadedSrc && view) load(src);
  }
  Array.prototype.forEach.call(tabs, function (b) {
    b.addEventListener('click', function () { show(b.getAttribute('data-part'), true); });
  });

  var langSel = document.getElementById('langSel');
  if (langSel && langs.length) {
    langSel.value = langOf(store(langKey) || '').code;
    langSel.addEventListener('change', function () {
      store(langKey, langSel.value);
      if (!useLang(langSel.value)) return;
      if (vocalOn && seq && playing()) sing();
      if (!view) return;
      if (onMelody) { load(data.voice); return; }
      var vb = document.querySelector('.pl-vocal');
      if (!vocalOn && vb) vb.click();            // the words show under the notes with Vocal on
      else if (loadedSrc) load(loadedSrc);
    });
  }

  if (view) {
    var first = onMelody ? data.voice : view.getAttribute('data-src');
    var k = location.hash.slice(1);
    var tab = k && document.querySelector('.part-tab[data-part="' + k + '"]');
    if (tab) show(k, false); else load(first);
    var rt = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { if (tk && Math.abs(view.clientWidth - layoutW) > 4) draw(); }, 200);
    });
  }

  /* ------------------------------------------------------------------ PDF
     The file is made here, in the browser, by pdf.js in a worker, and saved like any download: no print dialog. The
     work shows in the site's Saved dialog (AnthemSaved in site.js), open from the click: its Close is off until the
     file is in the reader's downloads, or could not be made, and then the same dialog says so. */
  var PDF_JS = me ? me.getAttribute('data-pdf-js') : '', STALL_MS = 60000;   // no step forward for this long: Close works
  var making = false;
  function openWork(file, stop) {
    var work = el('div', 'pdf-work', '<svg class="pdf-sheet" viewBox="0 0 52 68" fill="none" aria-hidden="true"><path class="page" d="M5 2h30l12 12v48a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z"/>' +
      [20, 42].map(function (y) {
        return '<path class="staff" d="' + [0, 3, 6, 9, 12].map(function (d) { return 'M11 ' + (y + d) + 'h30'; }).join('') + '"/>' +
          [[15, 9], [23, 6], [31, 3], [38, 6]].map(function (n, i) {
            var ny = y + (y > 30 ? 12 - n[1] : n[1]);
            return '<g class="note"><ellipse cx="' + n[0] + '" cy="' + ny + '" rx="2.3" ry="1.7"/><path d="M' + (n[0] + 1.8) + ' ' + ny + 'v-9"/></g>';
          }).join('');
      }).join('') + '</svg><div><p class="pdf-step" role="status"></p>' +
      '<div class="pdf-track" role="progressbar" aria-label="Making the PDF" aria-valuemin="0" aria-valuemax="100"><div class="pdf-fill"></div></div></div>');
    var notes = work.querySelectorAll('.note'), shown = 0, at = 0, idle = 0;
    var dlg = window.AnthemSaved.wait({ title: 'Preparing your sheet music', body: work, file: file, stop: function () { clearTimeout(idle); stop(); } });
    return {
      step: function (text, p) {
        clearTimeout(idle); idle = setTimeout(dlg.free, STALL_MS);
        var line = work.querySelector('.pdf-step');
        if (line.textContent !== text) line.textContent = text;
        at = Math.max(at, Math.min(1, p));
        work.querySelector('.pdf-fill').style.transform = 'scaleX(' + at.toFixed(3) + ')';
        work.querySelector('.pdf-track').setAttribute('aria-valuenow', Math.round(at * 100));
        for (; shown < notes.length && at >= (shown + 1) / (notes.length + 0.5); shown++) notes[shown].classList.add('on');
      },
      done: function (size, again) { clearTimeout(idle); dlg.done(file, size, 'Download again', again); },
      fail: function (text, retry) {
        clearTimeout(idle);
        work.classList.add('is-failed');
        work.querySelector('.pdf-step').textContent = text;
        dlg.fail('The PDF could not be made', 'Try again', retry);
      }
    };
  }
  // pdf.js in a worker, or on the page where a browser has none
  function writer(job, tell) {
    var w = null, stopped = false;
    function here() {
      return new Promise(function (resolve, reject) {
        if (window.AnthemPdf) { resolve(); return; }
        var s = el('script');
        s.src = PDF_JS; s.onload = resolve;
        s.onerror = function () { s.remove(); var e = new Error('pdf.js did not load'); e.net = true; reject(e); };
        document.head.appendChild(s);
      }).then(function () { return window.AnthemPdf.make(job, tell); });
    }
    return {
      out: new Promise(function (resolve, reject) {
        try { w = new Worker(PDF_JS); } catch (e) { here().then(resolve, reject); return; }
        w.onmessage = function (ev) {
          var m = ev.data;
          if (m.step) { tell(m); return; }
          w.terminate();
          if (m.pdf) { resolve(m); return; }
          var e = new Error(m.error); e.net = m.net; reject(e);
        };
        w.onerror = function (ev) { ev.preventDefault(); w.terminate(); if (!stopped) here().then(resolve, reject); };
        w.postMessage(job);
      }),
      stop: function () { stopped = true; if (w) w.terminate(); }
    };
  }
  function save(blob, name) {
    var a = el('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }
  function weight(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
  function makePdf(b) {
    if (making || !b.getAttribute('data-src')) return;
    making = true;
    var stopped = false, name = b.getAttribute('data-pdf') || 'sheet-music.pdf', extra = {};
    try { extra = JSON.parse(b.getAttribute('data-print') || '{}'); } catch (e) {}
    var work = openWork(name, function () { stopped = true; making = false; job.stop(); });
    var job = writer({ verovio: VEROVIO, src: b.getAttribute('data-src'), full: b.getAttribute('data-full') === '1', print: extra,
      name: name, footer: b.getAttribute('data-footer') || 'anthem.adjiebrotots.com' }, function (m) {
      if (stopped) return;
      work.step(m.step === 'draw' ? 'Drawing page ' + m.page + ' of ' + m.pages + '…' : m.step === 'write' ? 'Writing the PDF…' : 'Reading the score…', m.progress);
    });
    work.step('Reading the score…', 0.02);
    job.out.then(function (out) {
      if (stopped) return;
      making = false;
      var blob = new Blob([out.pdf], { type: 'application/pdf' });
      work.step('Writing the PDF…', 1);
      save(blob, name);
      work.done(out.pages + (out.pages === 1 ? ' page, ' : ' pages, ') + weight(blob.size), function () { save(blob, name); });
      try { if (window.gtag) window.gtag('event', 'file_download', { file_name: name, file_extension: 'pdf', link_text: 'PDF' }); } catch (e) {}
    }, function (e) {
      if (stopped) return;
      making = false;
      if (window.console) console.warn(e);
      work.fail(e.net ? 'A file it needs did not load. Check your connection.' : 'Something in this score could not be written. The MIDI downloads still work.', function () { makePdf(b); });
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button[data-pdf]');
    if (b) { e.preventDefault(); makePdf(b); }
  });
})();
