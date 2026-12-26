/* Anthem Madness: the guessing game (/national-anthem-guessing-game/, build/game.py). An anthem plays, four flags to choose from.
   The music is the anthem pages' own: the orchestra MIDI in spessasynth with the site's SoundFont files (see score.js), from
   where the singing starts. One synth plays every question; it is given only the instruments it does not have yet, and the
   next anthem's files are fetched while this one plays. */
(function () {
  'use strict';
  var box = document.getElementById('agGame'), data = document.getElementById('agData');
  if (!box || !data) return;
  data = JSON.parse(data.textContent);
  var VENDOR = '/assets/js/vendor/', CHOICES = 4;
  function $(s) { return box.querySelector(s); }
  var game = $('.ag-play'), end = $('.ag-end'), options = $('.ag-options'), say = $('.ag-say'), next = $('.ag-next');
  var btn = $('.pl-play'), seek = $('.pl-seek'), cur = $('.pl-cur'), dur = $('.pl-dur');
  var deck = [], round = 0, results = [], anthem = null, cued = false, answered = false;

  function shuffle(list) {
    list = list.slice();
    for (var i = list.length - 1; i > 0; i--) {
      var k = Math.floor(Math.random() * (i + 1)), x = list[i];
      list[i] = list[k]; list[k] = x;
    }
    return list;
  }
  function name(a) { return a.c.replace(/^the /, ''); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function flag(a) {
    var i = el('img');
    i.src = '/assets/img/flags/' + a.f + '.svg'; i.alt = ''; i.width = 96; i.height = 72;
    return i;
  }
  function link(a) {        // a new tab: the game stays
    var x = el('a', '', a.t);
    x.href = '/' + a.s + '/'; x.target = '_blank'; x.rel = 'noopener';
    return x;
  }

  /* ------------------------------------------------------------------ the orchestra */
  var ctx = null, bus = null, synth = null, seq = null, engine = null, files = {}, added = {}, raf = 0;
  function get(url) {       // a file once, tried again after a failure
    if (!files[url]) files[url] = fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ': ' + r.status);
      return r.arrayBuffer();
    }).catch(function (e) { delete files[url]; throw e; });
    return files[url];
  }
  function lacking(a) { return a.sf.filter(function (f) { return !added[f]; }); }
  function fetchAll(a) { return Promise.all([a.m].concat(lacking(a)).map(get)); }
  function start() {        // once: the synth and its sequencer
    if (engine) return engine;
    engine = Promise.all([ctx.audioWorklet.addModule(VENDOR + 'spessasynth_processor.min.js'), import(VENDOR + 'spessasynth.js')]).then(function (r) {
      synth = new r[1].WorkletSynthesizer(ctx);
      synth.connect(bus);
      // a new channel's settings are reported before the channel itself: skip those reports (score.js)
      var receive = synth.receiveEventCallback;
      synth.receiveEventCallback = function (ev) {
        var ch = ev && ev.data && ev.data.channel;
        if (typeof ch === 'number' && !this.midiChannels[ch]) return;
        return receive.call(this, ev);
      };
      return synth.isReady.then(function () {
        seq = new r[1].Sequencer(synth, { skipToFirstNoteOn: false });
        seq.loopCount = 0;
        seq.eventHandler.addEvent('songEnded', 'ag', function () {
          setTimeout(function () { if (cued && !game.hidden) { jump(0); seq.play(); loop(); } }, 50);      // again, until the reader moves on
        });
      });
    }).catch(function (e) { engine = null; throw e; });
    return engine;
  }
  function audio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (ctx || !AC || !window.AudioWorkletNode) return ctx;
    ctx = new AC();
    bus = ctx.createGain();
    bus.gain.value = 0;
    // The anthem pages' level (the piece's gain, then a limiter), with a compressor between: some anthems open 30 dB softer
    // than others, and a player who hears nothing cannot guess. It leaves 9 dB of that.
    var up = ctx.createGain();
    up.gain.value = Math.pow(10, 2 / 20);
    bus.connect(squeeze(-55, 20, 6, 0.02, 0.4)).connect(up).connect(squeeze(-2, 0, 20, 0.002, 0.15)).connect(ctx.destination);
    return ctx;
  }
  function squeeze(threshold, knee, ratio, attack, release) {
    var c = ctx.createDynamicsCompressor();
    c.threshold.value = threshold; c.knee.value = knee; c.ratio.value = ratio; c.attack.value = attack; c.release.value = release;
    return c;
  }
  // reading samples holds the audio thread, and the browser then plays the lost time in a rush: wait for a steady clock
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
  function cue(a) {         // everything this anthem needs is in the synth, which stands where the singing starts
    var banks = lacking(a);
    return Promise.all([fetchAll(a), start()]).then(function (r) {
      return banks.reduce(function (p, f, i) {
        return p.then(function () { return synth.soundBankManager.addSoundBank(r[0][i + 1], f); })
          .then(function () { added[f] = true; delete files[f]; });
      }, Promise.resolve()).then(function () {
        return new Promise(function (resolve) {
          seq.eventHandler.addEvent('songChange', 'ag', resolve);
          seq.loadNewSongList([{ binary: r[0][0], fileName: 'anthem.mid' }]);
        });
      });
    }).then(function () {
      jump(0);
      return settled();
    });
  }
  function playing() { return !!seq && !seq.paused; }
  function total() { return anthem.len - anthem.at; }
  function jump(sec) { seq.currentTime = Math.max(0, anthem.at - 0.05 + sec); }
  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function clock(t) {
    cur.textContent = fmt(t); dur.textContent = fmt(total());
    seek.value = Math.round(t / total() * 1000);
    seek.style.setProperty('--p', Math.max(0, Math.min(100, t / total() * 100)) + '%');
  }
  function face() {
    btn.classList.toggle('is-playing', playing());
    btn.setAttribute('aria-label', playing() ? 'Pause' : 'Play');
  }
  function loop() {
    cancelAnimationFrame(raf);
    face();
    (function tick() {
      if (!playing()) { face(); return; }
      if (!dragging) clock(Math.max(0, seq.currentTime - anthem.at));
      raf = requestAnimationFrame(tick);
    })();
  }
  function go() {
    volume(Math.pow(10, anthem.g / 20), 0.005);
    seq.play();
    loop();
  }
  // quick to fade when the music stops: its echo would sound into the next anthem
  function volume(to, time) { bus.gain.cancelScheduledValues(ctx.currentTime); bus.gain.setTargetAtTime(to, ctx.currentTime, time); }
  function play() {
    if (!audio()) { say.textContent = 'This browser cannot play the music.'; return; }
    if (ctx.state !== 'running') ctx.resume();     // inside the click: browsers start audio only on a gesture
    if (cued) { go(); return; }
    btn.disabled = true;
    say.textContent = 'Loading the orchestra…';
    cue(anthem).then(function () {
      cued = true;
      btn.disabled = false;
      say.textContent = '';
      go();
      each(function (b) { b.disabled = false; });
      if (deck[round + 1]) fetchAll(deck[round + 1]).catch(function () {});     // tried again when its turn comes
    }).catch(function () {
      btn.disabled = false;
      say.textContent = 'The music did not load. Press play to try again.';
    });
  }
  function pause() { if (playing()) { seq.pause(); volume(0, 0.06); } face(); }

  /* ------------------------------------------------------------------ the game */
  function each(f) { Array.prototype.forEach.call(options.children, f); }
  function ask() {
    anthem = deck[round]; cued = answered = false;
    // not a country already asked (it cannot be the answer), nor one with the same tune
    var rest = data.anthems.filter(function (a) {
      return deck.slice(0, round + 1).indexOf(a) < 0 && !(a.same && a.same === anthem.same);
    });
    options.textContent = '';
    options.classList.remove('is-over');
    shuffle(shuffle(rest).slice(0, CHOICES - 1).concat(anthem)).forEach(function (a) {
      var b = el('button', 'ag-option');
      b.type = 'button'; b.disabled = true; b.anthem = a;     // to press once the music plays
      b.appendChild(flag(a));
      b.appendChild(el('span', '', name(a)));
      b.addEventListener('click', function () { answer(b); });
      options.appendChild(b);
    });
    next.hidden = true;
    say.textContent = 'Press play to hear the anthem.';
    score();
    clock(0);
  }
  function score() {
    $('.ag-count').textContent = 'Question ' + (round + 1) + ' of ' + deck.length;
    $('.ag-score').textContent = 'Score ' + results.filter(Boolean).length;
    Array.prototype.forEach.call($('.ag-steps').children, function (s, i) {
      s.className = i < results.length ? (results[i] ? 'right' : 'wrong') : i === round ? 'now' : '';
    });
  }
  function mark(b, right) {
    b.classList.add(right ? 'right' : 'wrong');
    var m = el('span', 'ag-mark', right ? '✓' : '✕');
    m.setAttribute('aria-hidden', 'true');
    b.appendChild(m);
  }
  function answer(b) {
    if (answered) return;
    answered = true;
    var right = b.anthem === anthem;
    results.push(right);
    options.classList.add('is-over');
    each(function (o) {
      o.disabled = true;
      if (o.anthem === anthem) mark(o, true); else if (o === b) mark(o, false);
    });
    say.textContent = right ? 'Correct! This is ' : 'Not this one. This is ';
    say.appendChild(link(anthem));
    say.appendChild(document.createTextNode(', the national anthem of ' + anthem.c + '.'));
    score();
    next.textContent = round + 1 < deck.length ? 'Next anthem' : 'See your score';
    next.hidden = false;
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function finish() {
    game.hidden = true; end.hidden = false;
    var h = end.querySelector('h2'), list = end.querySelector('.ag-list');
    h.textContent = 'You got ' + results.filter(Boolean).length + ' out of ' + deck.length;
    list.textContent = '';
    deck.forEach(function (a, i) {
      var li = el('li'), t = el('span', '', name(a)), s = el('small');
      s.appendChild(link(a)); t.appendChild(s);
      li.appendChild(flag(a)); li.appendChild(t);
      li.appendChild(el('b', results[i] ? 'right' : '', results[i] ? '✓ Correct' : '✕ Wrong'));
      list.appendChild(li);
    });
    h.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function begin() {
    deck = shuffle(data.anthems).slice(0, data.rounds);
    round = 0; results = [];
    end.hidden = true; game.hidden = false;
    ask();
  }

  btn.addEventListener('click', function () { if (playing()) pause(); else play(); });
  next.addEventListener('click', function () {
    pause();
    round++;
    if (round >= deck.length) { finish(); return; }
    ask();
    $('#agTitle').focus({ preventScroll: true });
    play();
  });
  $('.ag-again').addEventListener('click', function () { begin(); $('#agTitle').focus({ preventScroll: true }); play(); });
  // a drag moves the music once, when it ends
  var dragging = false;
  seek.addEventListener('input', function () { if (cued) dragging = true; clock(seek.value / 1000 * total()); });
  seek.addEventListener('change', function () { dragging = false; if (cued) jump(seek.value / 1000 * total()); else clock(0); });
  begin();
})();
