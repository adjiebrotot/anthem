/* Anthem Madness: the guessing game (/national-anthem-guessing-game/, build/game.py). An anthem plays, four flags to choose from.
   The music is the anthem pages' own: the orchestra MIDI in spessasynth with the site's SoundFont files (see score.js), from
   where the singing starts, or the MIDI of its chorus. One synth plays every question; it is given only the instruments it does
   not have yet, and the next anthem's files are fetched while this one plays. With "Play with vocal", CHIMERA sings the words
   (vocal.js, as on the anthem pages): a voice of its own for each question, warm before the first note. */
(function () {
  'use strict';
  var box = document.getElementById('agGame'), data = document.getElementById('agData');
  if (!box || !data) return;
  data = JSON.parse(data.textContent);
  var VENDOR = '/assets/js/vendor/', CHOICES = 4;
  function $(s) { return box.querySelector(s); }
  var setup = $('.ag-setup'), game = $('.ag-play'), end = $('.ag-end'), options = $('.ag-options'), say = $('.ag-say'), next = $('.ag-next');
  var player = $('.ag-player'), btn = $('.pl-play'), seek = $('.pl-seek'), cur = $('.pl-cur'), dur = $('.pl-dur');
  var opts = {}, pool = [], deck = [], round = 0, results = [], anthem = null, cued = false, answered = false, dragging = false;

  /* What a right answer is worth: FULL points up to SOON seconds after the music starts, then steadily less, LEAST from LATE
     seconds on. Seconds only: a share of the anthem, or the time it has left, would favour the long ones. */
  var FULL = 100, LEAST = 20, SOON = 3, LATE = 30;
  var began = 0;            // when this question's music first sounded
  function worth() {
    if (!opts.speed) return 1;
    var sec = began ? (performance.now() - began) / 1000 : 0;
    return Math.round(FULL - (FULL - LEAST) * Math.max(0, Math.min(1, (sec - SOON) / (LATE - SOON))));
  }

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
  var ctx = null, bus = null, loud = null, synth = null, seq = null, engine = null, files = {}, added = {}, turn = 0, queue = Promise.resolve();
  function get(url) {       // a file once, tried again after a failure
    if (!files[url]) files[url] = fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ': ' + r.status);
      return r.arrayBuffer();
    }).catch(function (e) { delete files[url]; throw e; });
    return files[url];
  }
  function midi(a) { return opts.chorus && a.ch || a.m; }
  function sung(a) { return opts.vocal && !!a.v; }      // Spain has no words
  // the second it starts at: a voice needs LEAD seconds before its first note, or it leaves that note out
  var LEAD = 0.9;
  function from(a) { return opts.chorus && a.ch ? 0 : Math.max(0, a.at - (sung(a) ? LEAD : 0.05)); }
  function lacking(a) { return a.sf.filter(function (f) { return !added[f]; }); }
  function fetchAll(a) { return Promise.all([midi(a)].concat(lacking(a)).map(get)); }
  function prepare(a) {     // the next anthem's files; fetchAll() and sing() try again what fails here
    fetchAll(a).catch(function () {});
    if (sung(a)) get(a.v).catch(function () {});
  }

  /* ------------------------------------------------------------------ the voice */
  // clockAt: the music was at second `sec` when the audio clock was at `at` (as vpos in score.js); held: where it waits to go on,
  // moved: put there by a jump, not by a pause
  var voice = null, clockAt = null, held = 0, moved = false;
  function silent(a) { return opts.chorus && a.ch && sung(a) ? LEAD : 0; }      // the silence put before a chorus
  /* The chorus often starts on its first word, which leaves a voice no time for the consonants. This gives its MIDI a silence
     first: every track's first event comes LEAD seconds later, at the 120 bpm a MIDI file has before its first tempo. */
  function delayed(buf) {
    var d = new DataView(buf), b = new Uint8Array(buf), out = [], p = 8 + d.getUint32(4);
    out.push(b.slice(0, p));
    while (p + 8 <= b.length) {
      var len = d.getUint32(p + 4), q = p + 8, end = q + len, wait = 0;
      if (d.getUint32(p) === 0x4D54726B) {      // MTrk
        do { wait = wait * 128 + (b[q] & 127); } while (b[q++] & 128);
        wait += Math.round(LEAD * 2 * d.getUint16(12));
        var first = [wait & 127];
        while (wait = Math.floor(wait / 128)) first.unshift(wait & 127 | 128);
        var head = new Uint8Array(8);
        head.set(b.subarray(p, p + 4));
        new DataView(head.buffer).setUint32(4, first.length + end - q);
        out.push(head, new Uint8Array(first), b.slice(q, end));
      } else out.push(b.slice(p, end));
      p = end;
    }
    return new Blob(out).arrayBuffer();
  }
  function hush() { if (voice) voice.close(); voice = null; }
  function sing(a) {        // the voice for this anthem, once its MIDI is in the sequencer; without one the orchestra plays alone
    var song = seq.midiData, off = silent(a) ? a.cb[0] - LEAD * 2 : 0, words;
    return Promise.all([import(data.vocal.js), get(a.v)]).then(function (r) {
      var d = JSON.parse(new TextDecoder().decode(r[1]));
      if (silent(a)) d.notes = d.notes.filter(function (n) { return n[0] > a.cb[0] - 0.05 && n[0] < a.cb[1] + 0.05; });
      words = URL.createObjectURL(new Blob([JSON.stringify(d)]));
      return r[0].createVoice({ ctx: ctx, out: loud, wasm: data.vocal.wasm, worklet: data.vocal.worklet, data: words,
        beatToSec: function (b) { return song.midiTicksToSeconds((b - off) * song.timeDivision); } });
    }).then(function (v) { hush(); voice = v; }, function (e) { if (window.console) console.warn(e); })
      .then(function () { if (words) URL.revokeObjectURL(words); });
  }
  function at() { return clockAt ? clockAt.sec + ctx.currentTime - clockAt.at : held; }
  function anchor(sec) {    // in the same task as the sequencer's play or jump, so both start together
    clockAt = { sec: sec, at: ctx.currentTime };
    if (voice) voice.play(sec, 1);
  }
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
          var mine = turn;
          if (voice) voice.stop();
          setTimeout(function () { if (cued && mine === turn) { seq.play(); jump(0); } }, 50);      // again, until the reader moves on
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
    loud = squeeze(-2, 0, 20, 0.002, 0.15);      // the voice joins here: its own level is even already
    bus.connect(squeeze(-55, 20, 6, 0.02, 0.4)).connect(up).connect(loud).connect(ctx.destination);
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
  // everything this anthem needs is in the synth, which stands at its first note. One at a time: a game left while its music
  // loads can be followed by another at once
  function cue(a, mine) {
    function left() { if (mine !== turn) throw new Error('left'); }
    queue = queue.catch(function () {}).then(function () {
      left();
      hush();
      var banks = lacking(a);
      return Promise.all([fetchAll(a), start()]).then(function (r) {
        return banks.reduce(function (p, f, i) {
          return p.then(function () { return synth.soundBankManager.addSoundBank(r[0][i + 1], f); })
            .then(function () { added[f] = true; delete files[f]; });
        }, Promise.resolve()).then(function () {
          left();
          return silent(a) ? delayed(r[0][0]) : r[0][0];
        }).then(function (song) {
          return new Promise(function (resolve) {
            seq.eventHandler.addEvent('songChange', 'ag', resolve);
            seq.loadNewSongList([{ binary: song, fileName: 'anthem.mid' }]);
          });
        });
      }).then(function () { left(); return sung(a) ? sing(a) : null; }).then(function () {
        if (mine !== turn) hush();
        left();
        jump(0);
        return settled();
      });
    });
    return queue;
  }
  function playing() { return !!seq && !seq.paused; }
  function total() { return cued ? seq.duration - from(anthem) : 0; }
  function jump(sec) {
    held = from(anthem) + Math.max(0, sec);
    moved = !playing();
    seq.currentTime = held;
    if (!moved) anchor(held);
  }
  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function clock(t) {
    var all = total(), p = all ? Math.max(0, Math.min(1, t / all)) : 0;
    cur.textContent = fmt(t); dur.textContent = fmt(all);
    seek.value = Math.round(p * 1000);
    seek.style.setProperty('--p', p * 100 + '%');
  }
  function face() {
    btn.classList.toggle('is-playing', playing());
    btn.setAttribute('aria-label', playing() ? 'Pause' : 'Play');
  }
  // quick to fade when the music stops: its echo would sound into the next anthem
  function volume(to, time) { bus.gain.cancelScheduledValues(ctx.currentTime); bus.gain.setTargetAtTime(to, ctx.currentTime, time); }
  function go() {
    volume(Math.pow(10, anthem.g / 20), 0.005);
    seq.play();
    // a jump made while it was paused landed on the next MIDI event, up to 0.1 s too far: one made while it plays is exact
    if (moved) jump(held - from(anthem)); else anchor(held);
    face();
  }
  function pause() {
    if (playing()) {
      held = at(); clockAt = null;
      seq.pause();
      if (voice) voice.stop();
      volume(0, 0.06);
    }
    face();
  }
  function load() {         // this question's music, which starts by itself; called inside a click, or the browser keeps it silent
    if (!audio()) { say.textContent = 'This browser cannot play the music.'; return; }
    if (ctx.state !== 'running') ctx.resume();
    var mine = ++turn;
    btn.disabled = true; next.hidden = true;
    say.textContent = opts.vocal ? 'Loading the orchestra and the voice…' : 'Loading the orchestra…';
    cue(anthem, mine).then(function () {
      if (mine !== turn) return;
      cued = true;
      btn.disabled = false;
      say.textContent = (sung(anthem) && !voice ? 'The voice did not load. ' : '') + 'Listen, then pick the country.';
      go();
      began = performance.now() + silent(anthem) * 1000;
      each(function (b) { b.disabled = false; });
      if (deck[round + 1]) prepare(deck[round + 1]);
    }).catch(function () {
      if (mine !== turn) return;
      say.textContent = 'The music did not load.';
      next.textContent = 'Try again';
      next.hidden = false;
    });
  }

  /* ------------------------------------------------------------------ the game */
  function each(f) { Array.prototype.forEach.call(options.children, f); }
  function show(part) { [setup, game, end].forEach(function (p) { p.hidden = p !== part; }); }
  function sum(key) { return results.reduce(function (n, r) { return n + r[key]; }, 0); }
  function ask() {
    anthem = deck[round]; cued = answered = false; began = 0;
    // not a country already asked (it cannot be the answer), nor one with the same tune
    var rest = pool.filter(function (a) {
      return deck.slice(0, round + 1).indexOf(a) < 0 && !(a.same && a.same === anthem.same);
    });
    options.textContent = '';
    options.classList.remove('is-over');
    options.classList.toggle('no-names', opts.flags);     // hidden to the eye only: a screen reader has nothing else to go by
    shuffle(shuffle(rest).slice(0, CHOICES - 1).concat(anthem)).forEach(function (a) {
      var b = el('button', 'ag-option');
      b.type = 'button'; b.disabled = true; b.anthem = a;     // to press once the music plays
      b.appendChild(flag(a));
      b.appendChild(el('span', '', name(a)));
      b.addEventListener('click', function () { answer(b); });
      options.appendChild(b);
    });
    score();
    clock(0);
    $('#agTitle').focus({ preventScroll: true });
    load();
  }
  function score() {
    $('.ag-count').textContent = 'Question ' + (round + 1) + ' of ' + deck.length;
    $('.ag-score').textContent = 'Score ' + sum('points');
    Array.prototype.forEach.call($('.ag-steps').children, function (s, i) {
      s.className = i < results.length ? (results[i].right ? 'right' : 'wrong') : i === round ? 'now' : '';
    });
  }
  function left(n) {        // the bar and the number of points a right answer brings now
    $('.ag-left i').style.transform = 'scaleX(' + n / FULL + ')';
    $('.ag-clock b').textContent = n + ' points';
  }
  function mark(b, right) {
    b.classList.add(right ? 'right' : 'wrong');
    var m = el('span', 'ag-mark', right ? '✓' : '✕');
    m.setAttribute('aria-hidden', 'true');
    b.appendChild(m);
  }
  function answer(b) {
    if (answered) return;
    var right = b.anthem === anthem, points = right ? worth() : 0;
    answered = true;
    results.push({ right: right ? 1 : 0, points: points });
    if (opts.speed) left(points);
    options.classList.add('is-over');
    each(function (o) {
      o.disabled = true;
      if (o.anthem === anthem) mark(o, true); else if (o === b) mark(o, false);
    });
    say.textContent = (right ? 'Correct!' + (opts.speed ? ' ' + points + ' points.' : '') : 'Not this one.') + ' This is ';
    say.appendChild(link(anthem));
    say.appendChild(document.createTextNode(', the national anthem of ' + anthem.c + '.'));
    score();
    next.textContent = round + 1 < deck.length ? 'Next anthem' : 'See your score';
    next.hidden = false;
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function begin() {
    ['chorus', 'flags', 'vocal', 'pause', 'speed'].forEach(function (k) { opts[k] = setup.elements[k].checked; });
    opts.level = +setup.elements.level.value;
    pool = data.anthems.filter(function (a) { return a.lv <= opts.level; });
    deck = shuffle(pool).slice(0, data.rounds);
    round = 0; results = [];
    if (opts.vocal) { import(data.vocal.js).catch(function () {}); fetch(data.vocal.wasm).catch(function () {}); }     // meanwhile
    $('.ag-clock').hidden = !opts.speed;
    player.hidden = !opts.pause;
    show(game);
    ask();
    tick();
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function stop() { turn++; pause(); hush(); cued = false; }
  function finish() {
    stop();
    show(end);
    var h = end.querySelector('h2'), list = end.querySelector('.ag-list');
    h.textContent = 'You got ' + sum('right') + ' out of ' + deck.length;
    end.querySelector('.ag-sum').textContent = (opts.speed ? sum('points') + ' of ' + FULL * deck.length + ' points. ' : '') +
      'Difficulty: ' + ['Easy', 'Medium', 'Hard'][opts.level - 1] + (opts.chorus ? ', chorus only' : '') + (opts.flags ? ', flags only' : '') + (opts.vocal ? ', with vocal' : '') + (opts.pause ? ', with pause and rewind' : '') + '.';
    list.textContent = '';
    deck.forEach(function (a, i) {
      var r = results[i], li = el('li'), t = el('span', '', name(a)), s = el('small');
      s.appendChild(link(a)); t.appendChild(s);
      li.appendChild(flag(a)); li.appendChild(t);
      li.appendChild(el('b', r.right ? 'right' : '', r.right ? '✓ ' + (opts.speed ? r.points + ' points' : 'Correct') : '✕ Wrong'));
      list.appendChild(li);
    });
    h.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function choose() { stop(); show(setup); setup.querySelector(':checked').focus({ preventScroll: true }); }
  var raf = 0;
  function tick() {         // the two clocks, while a game is on
    cancelAnimationFrame(raf);
    if (game.hidden) return;
    if (opts.speed && !answered) left(worth());
    if (opts.pause && cued && !dragging) clock(Math.max(0, seq.currentTime - from(anthem)));
    if (voice && clockAt && playing()) {
      // a sleeping tab can leave the two apart
      if (Math.abs(at() - seq.currentTime) > 0.35 && ctx.currentTime - clockAt.at > 2) anchor(seq.currentTime);
      voice.tick();
    }
    raf = requestAnimationFrame(tick);
  }

  // no speed points with pause and rewind: a pause would be free thinking time. The choice comes back with the pause gone
  var speed = setup.elements.speed, wanted = speed.checked;
  setup.elements.pause.addEventListener('change', function () {
    if (this.checked) wanted = speed.checked;
    speed.disabled = this.checked;
    speed.checked = !this.checked && wanted;
  });
  setup.addEventListener('submit', function (e) { e.preventDefault(); begin(); });
  btn.addEventListener('click', function () { if (playing()) pause(); else if (cued) go(); });
  next.addEventListener('click', function () {
    if (!answered) { load(); return; }      // Try again
    if (round + 1 >= deck.length) { finish(); return; }
    stop();
    round++;
    ask();
  });
  $('.ag-again').addEventListener('click', begin);
  $('.ag-change').addEventListener('click', choose);
  $('.ag-quit').addEventListener('click', choose);
  // a drag moves the music once, when it ends
  seek.addEventListener('input', function () { if (cued) { dragging = true; clock(seek.value / 1000 * total()); } });
  seek.addEventListener('change', function () { dragging = false; if (cued) jump(seek.value / 1000 * total()); else clock(0); });
  show(setup);
})();
