/* Anthem Madness: CHiAKi, the second singer of the Vocal menu (the first is CHIMERA, vocal.js).

   CHiAKi (DiffSinger) is a voicebank by Chiaki.C: chiaki.ch/en/character/chiaki. It runs here, in the reader's browser:
   a Worker (chiaki-worker.js) sings the melody a line at a time, and this module plans the lines, keeps what was sung and
   plays it in time with the orchestra, with the same methods as vocal.js's voice (play, tick, stop, close, setVolume).

   The voice is a big download the first time (manifest.json lists it, about 112 MB), so nothing waits for it:
   - the models are kept in the browser (Cache Storage), and so is every line sung (SUNG, the newest 150 MB): an anthem
     heard before starts at once, without the models even being loaded;
   - until CHiAKi can keep ahead of the music, the default voice sings (o.standIn), and CHiAKi takes over between two
     lines, from the first line after which every other one will be ready in time (onTime);
   - while the music plays CHiAKi sings on through the whole song, so on a slow device the next time around is all there. */

var SUNG = 'chiaki-sung', KEEP = 150e6, REV = 1;     // REV: change it when the same line would now sound different
var VOICE_DB = -9.8;                                 // as loud as the default voice at the slider's middle (vocal.js; measured, LUFS)
var DECIDE = 1.6;                                    // who sings a line is settled this long (s) before it starts
var PATIENCE = 8;                                    // a voice already in the browser is waited for this long (s)
var TRY = 'am-chiaki-try', PACE = 'am-chiaki-pace', HAVE = 'am-chiaki', NOGPU = 'am-chiaki-nogpu';

function keep(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
function hash(s, seed) {      // cyrb53
  var a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/* ------------------------------------------------------------------ the crew: the Worker with the models, one per page */

var crew = null, manifests = {};
function manifestOf(url) {
  if (!manifests[url]) manifests[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error('the voice: ' + r.status); return r.json(); })
    .catch(function (e) { delete manifests[url]; throw e; });
  return manifests[url];
}
/** how much of the voice is not in this browser yet, in bytes */
async function missing(man, base) {
  try {
    var have = {}, left = 0;
    (await (await caches.open('chiaki-voice')).keys()).forEach(function (k) { have[k.url] = 1; });
    Object.keys(man.files).forEach(function (f) {
      man.files[f].parts.forEach(function (p) { if (!have[new URL(base + p[0], location.href).href]) left += p[1]; });
    });
    return left;
  } catch (e) { return man.bytes; }
}
function hire(o, man, base) {
  if (crew) return crew;
  var c = crew = { job: null, ready: false, done: 0, total: man.bytes, started: 0, error: null, heard: new Set() };
  var saved = (keep(PACE) || '').split(',').map(Number);
  c.known = saved[0] > 0;                          // how fast this device is, from an earlier visit
  c.pace = c.known ? saved[0] : 1;                 // seconds of work for a second of song
  c.start = saved[1] > 0 ? saved[1] : 6;           // seconds from the files to the first line
  c.tell = function () { c.heard.forEach(function (f) { f(); }); };
  function fail(msg) {
    if (crew !== c) return;
    c.error = msg;
    retire();
    c.tell();
  }
  // a graphics card that cannot do it: once more on the processor, and from now on (for this version of the voice)
  function without(msg) {
    if (c.gpu !== true || crew !== c) return false;
    if (window.console) console.warn('CHiAKi, without the graphics card:', msg);
    keep(NOGPU, man.version);
    var j = c.job;
    c.w.terminate();
    c.job = null; c.ready = false; c.gpu = false; c.loaded = 0; c.sang = c.known = false; c.pace = 1; c.started = 0; c.fails = 0;
    begin(false);
    if (j) j(null, true);
    return true;
  }
  function begin(gpu) {
    c.w = new Worker(o.worker, { type: 'module' });
    c.w.onmessage = hear;
    c.w.onerror = function (e) { e.preventDefault(); fail(e.message || 'its worker did not start'); };
    c.w.postMessage({ type: 'load', manifest: man, base: base, gpu: gpu });
  }
  function hear(e) {
    if (e.target !== c.w) return;
    var m = e.data, j = c.job;
    if (m.type === 'load') {
      c.done = m.done; c.total = m.total;
      if (m.done >= m.total && !c.loaded) { c.loaded = performance.now(); keep(TRY, '1'); }
    } else if (m.type === 'start') c.started = m.done / m.total;
    else if (m.type === 'ready') {
      c.ready = true; c.gpu = m.gpu;
      c.start = (performance.now() - c.loaded) / 1000;
    } else if (m.type === 'sung') {
      keep(TRY, null);
      var pace = m.took / m.seconds;
      c.pace = c.sang ? c.pace * 0.5 + pace * 0.5 : pace;      // the first line also builds the graphics card's programs
      c.sang = true;
      keep(PACE, c.pace.toFixed(3) + ',' + c.start.toFixed(1));
      c.job = null; j(m);
    } else if (m.type === 'failed') {
      if (without(m.message)) { c.tell(); return; }
      if (window.console) console.warn('CHiAKi:', m.message);
      c.job = null; j(null);
      if (++c.fails > 2) { fail(m.message); return; }
    } else if (m.type === 'error') {
      c.gpu = !!m.gpu && c.loaded > 0;      // the files were there, so it was the card
      if (!without(m.message)) { fail(m.message); return; }
    }
    c.tell();
  }
  c.fails = 0;
  begin(keep(NOGPU) === man.version ? false : o.gpu);
  window.addEventListener('pagehide', left);
  document.addEventListener('visibilitychange', left);
  return c;
}
function left(e) { if (e.type === 'pagehide' || document.hidden) keep(TRY, null); }     // the page was left, it did not die
/** the reader went back to the default voice: stop what is loading and give the memory back (what is cached stays) */
export function retire() {
  if (!crew) return;
  crew.w.terminate();
  crew = null;
  window.removeEventListener('pagehide', left);
  document.removeEventListener('visibilitychange', left);
  keep(TRY, null);
}

/* ------------------------------------------------------------------ the plan: a line of notes as the models take it */

/** the octave: the written melody goes where most of it lies well for this voice */
export function octaveOf(notes, shift) {
  var best = 0, low = Infinity, all = 0;
  notes.forEach(function (n) { all += n[1]; });
  [0, 12, -12, 24, -24].forEach(function (by) {
    var cost = Math.abs(by) / 12 * 0.02;
    notes.forEach(function (n) {
      var m = n[2] - shift + by;
      cost += (Math.max(0, m - 76) + Math.max(0, 57 - m)) * n[1] / all;
    });
    if (cost < low) { low = cost; best = by; }
  });
  return best - shift;
}
/** a line's words, from vowel to vowel (the sounds before a vowel are sung at the end of the word before, so the vowel falls on
 *  the beat), and its notes; `len(i)` is note i's length in seconds, `up` the octave, `soundsOf` how the words are said (chiaki-words.js) */
export function planLine(line, lang, man, up, len, soundsOf) {
  var ids = man.phonemes, codes = man.languages;
  function id(p) { return ids[p]; }
  function code(p) { return codes[p.split('/')[0]] || 0; }
  var tone = Math.round(line[0][2] + up), words = [[0, tone, ['SP']]], notes = [];
  line.forEach(function (n, i) {
    var t = Math.round(len(i) * 1e4) / 1e4, midi = n[2] + up;
    notes.push([t, midi]);
    if (i && n[3].melisma) { words[words.length - 1][0] += t; return; }
    var s = n[3].melisma ? soundsOf(Object.assign({}, n[3], { onset: [], coda: [] }), lang, man.pinyin) : soundsOf(n[3], lang, man.pinyin);
    // the same consonant twice, the end of one word and the start of the next, is said once
    var last = words[words.length - 1][2], on = s.onset.slice();
    if (on.length && last.length > 1 && last[last.length - 1] === on[0]) last.pop();
    words[words.length - 1][2] = last.concat(on);
    words.push([t, Math.round(midi), [s.vowel].concat(s.coda)]);
  });
  return {
    words: words.map(function (w) { var p = w[2].filter(function (x) { return id(x) !== undefined; }); return [Math.round(w[0] * 1e4) / 1e4, w[1], p.map(id), p.map(code)]; }),
    notes: notes
  };
}

/* ------------------------------------------------------------------ the sound: CHiAKi's own mixing notes */

function chain(ctx, node, out) {
  var at = node;
  function eq(type, f, gain, q) {
    var b = ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.gain.value = gain;
    if (q) b.Q.value = q;
    at = at.connect(b);
  }
  eq('highpass', 80, 0, 0.7);
  eq('peaking', 300, -2, 1);
  eq('peaking', 3000, 3, 1.4);
  eq('peaking', 6000, 2, 1.4);
  eq('highshelf', 10000, 2);
  var comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.12; comp.knee.value = 6;
  var gate = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver();
  at.connect(comp).connect(gate);
  // the hall of the orchestra, a little of it
  var ir = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 1.8), ctx.sampleRate), seed = 53;
  for (var c = 0; c < 2; c++) {
    var d = ir.getChannelData(c);
    for (var j = Math.ceil(ctx.sampleRate * 0.02); j < d.length; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      d[j] = (seed / 2147483648 - 1) * Math.exp(-3.8 * j / ctx.sampleRate);
    }
  }
  room.buffer = ir;
  wet.gain.value = 0.45;
  var dark = ctx.createBiquadFilter();
  dark.frequency.value = 5000;
  comp.connect(dark).connect(room).connect(wet).connect(gate);
  gate.connect(out);
  return gate;
}

/* ------------------------------------------------------------------ the voice */

export async function createVoice(o) {
  // o: { ctx, out, volume, worklet, worker, words, manifest (URLs), data (URL of the -vocal.json), beatToSec, phrasesOf (vocal.js),
  //      standIn(out) -> the default voice, at(), rate() (where Play would start), tell(text) (a line for the player) }
  var ctx = o.ctx, base = o.manifest.split('?')[0].replace(/[^/]*$/, ''), born = performance.now();
  var r = await Promise.all([
    manifestOf(o.manifest),
    fetch(o.data).then(function (res) { if (!res.ok) throw new Error('words: ' + res.status); return res.json(); }),
    ctx.audioWorklet.addModule(o.worklet),
    import(o.words)
  ]);
  var man = r[0], data = r[1], notes = data.notes || [], closed = false, failed = '';
  var phrases = o.phrasesOf(notes, o.beatToSec, data.lang === 'en'), up = octaveOf(notes, data.shift || 0);

  var node = new AudioWorkletNode(ctx, 'am-voice', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
  var gain = ctx.createGain(), gate = chain(ctx, node, gain);
  function level(v) { return Math.pow(10, VOICE_DB / 20) * Math.pow(2 * Math.max(0, Math.min(1, v)), 2); }
  var volume = o.volume === undefined ? 0.5 : o.volume;
  gain.gain.value = level(volume);
  gain.connect(o.out);

  /* the lines at a speed: { t (the music's second of its first beat), len (s at this speed), job, key, got: {pcm, lead} } */
  var takes = {}, made = {}, box = null;
  function lines(rate) {
    if (takes[rate]) return takes[rate];
    var all = takes[rate] = phrases.map(function (ph) {
      var plan = planLine(ph, data.lang, man, up, function (i) {
        var l = (o.beatToSec(ph[i][0] + ph[i][1]) - o.beatToSec(ph[i][0])) / rate;
        return ph[i][4] ? l - Math.min(0.15, 0.3 * l) : l;
      }, r[3].soundsOf);
      var text = JSON.stringify([man.version, REV, ctx.sampleRate, plan]), len = 0;
      plan.notes.forEach(function (n) { len += n[0]; });
      return { t: o.beatToSec(ph[0][0]), len: len, plan: plan, key: hash(text, 1).toString(36) + hash(text, 2).toString(36), seed: hash(text, 3) % 4294967296 };
    });
    all.looked = look(all);
    return all;
  }
  function got(it) { return made[it.key] && made[it.key].pcm ? made[it.key] : null; }
  function settled(it) { return !!made[it.key]; }          // sung, or it could not be (then the default voice has it)
  // the lines sung on an earlier visit
  function urlOf(key) { return base + 'sung/' + key; }
  async function look(all) {
    try {
      box = box || await caches.open(SUNG);
      await Promise.all(all.map(async function (it) {
        if (got(it)) return;
        var res = await box.match(urlOf(it.key), { ignoreSearch: true });
        if (res && !got(it)) made[it.key] = { lead: +res.headers.get('x-lead'), pcm: new Int16Array(await res.arrayBuffer()) };
      }));
    } catch (e) { box = null; }
  }
  async function put(key, m) {
    if (!box) return;
    try {
      var url = urlOf(key) + '?n=' + m.pcm.byteLength;
      await box.put(url, new Response(m.pcm.slice().buffer, { headers: { 'x-lead': String(m.lead) } }));
      var keys = await box.keys(), sum = 0;       // oldest first
      for (var i = keys.length - 1; i >= 0; i--) {
        sum += +(/n=(\d+)/.exec(keys[i].url) || [0, 0])[1];
        if (sum > KEEP) await box.delete(keys[i]);
      }
    } catch (e) {}
  }

  /* ------------------------------ singing ahead */
  var run = null, runs = 0, all = lines(o.rate ? o.rate() : 1), cached = false, crewOf = null;
  function here() { return run ? run.t0 + (ctx.currentTime - run.a0) * run.rate : o.at ? o.at() : 0; }     // the music's second
  function speed() { return run ? run.rate : o.rate ? o.rate() : 1; }
  /** seconds until line i starts to sound (before Play: as if it were pressed now) */
  function until(it) { return (it.t - here()) / speed() - 0.35 - (run ? 0 : -0.5); }
  function current() {       // the line at the music's place, or the next one
    var now = here();
    for (var i = 0; i < all.length; i++) if (all[i].t + all[i].len * speed() > now + 0.2) return i;
    return all.length;
  }
  function loadLeft() {      // seconds until the models are up
    if (!crewOf) return Infinity;
    if (crewOf.ready) return 0;
    if (!crewOf.loaded) return cached ? crewOf.start + 1 : Infinity;
    return Math.max(0.5, crewOf.start - (performance.now() - crewOf.loaded) / 1000);
  }
  /** will CHiAKi have every line from i on ready before its turn? */
  function onTime(i) {
    var t = -1;
    for (var k = i; k < all.length; k++) {
      if (settled(all[k])) continue;
      if (failed) return false;
      if (t < 0) { t = loadLeft(); if (t === Infinity) return false; }
      t += (all[k].len + 0.7) * crewOf.pace * 1.15;
      if (t > until(all[k]) - DECIDE - 0.2) return false;
    }
    return true;
  }
  /** the next line to sing. A slow device cannot catch up with the music from where it is, so it starts at the first line from
   *  which it can be on time to the end; the ones before that come after, for the next time around */
  function wanted() {
    var from = current(), n = all.length, i;
    for (i = from; i < n && !onTime(i);) i++;
    if (i < n) from = i;
    for (i = 0; i < n; i++) {
      var it = all[(from + i) % n];
      if (!settled(it)) return it;
    }
    return null;
  }
  /** the models, when a line is not here yet */
  async function enlist() {
    if (crewOf || closed || failed || all.every(settled)) return;
    var bytes = await missing(man, base);
    if (crewOf || closed) return;
    cached = !bytes;
    if (bytes) keep(HAVE, null);
    crewOf = hire(o, man, base);
    crewOf.heard.add(heard);
    callStandIn();
    // ask the browser not to clear the voice when it needs room (Firefox would ask the reader)
    if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(function () {});
    heard();
  }
  function pump() {
    if (closed || failed || !crewOf || !crewOf.ready || crewOf.job) return;
    var it = wanted();
    if (!it) return;
    crewOf.job = function (m, again) {
      if (again) return;
      made[it.key] = m ? { pcm: m.pcm, lead: m.lead } : { bad: true };
      if (m) put(it.key, m);
    };
    crewOf.w.postMessage({ type: 'sing', id: it.key, words: it.plan.words, notes: it.plan.notes, seed: it.seed, silence: man.phonemes.SP, rate: ctx.sampleRate });
  }

  /* ------------------------------ the default voice, until then */
  var stand = null, standing = null, side = null;
  function callStandIn() {
    if (standing || closed || !o.standIn) return standing;
    side = ctx.createGain();
    side.connect(o.out);
    standing = o.standIn(side).then(function (v) {
      if (closed) { v.close(); return; }
      stand = v;
      v.setVolume(volume);
      if (run) { run.stand = true; v.play(here(), run.rate); }
      heard();
    }, function () { standing = null; });
    return standing;
  }
  function turn(open, at) {
    if (!side || run.side === open) return;
    run.side = open;
    side.gain.cancelScheduledValues(ctx.currentTime);
    side.gain.setTargetAtTime(open ? 1 : 0, Math.max(ctx.currentTime, at), 0.05);
  }

  /* ------------------------------ what the player says */
  var said = null;
  function heard() {
    if (closed) return;
    if (crewOf && crewOf.error && !failed) {
      failed = crewOf.error;
      callStandIn();
      if (o.tell) o.tell('CHiAKi could not sing here (' + failed + '), so the default voice does', true);
    }
    pump();
    var text = '', c = crewOf;
    if (!failed && c && !all.every(settled)) {
      if (!c.loaded && !cached) text = 'CHiAKi is on the way: ' + Math.floor(c.done / 1e6) + ' of ' + Math.round(c.total / 1e6) + ' MB';
      else if (!c.ready) text = 'CHiAKi is warming up… ' + Math.round(c.started * 100) + '%';
      else if (!(run && run.mine) && !onTime(current())) text = 'CHiAKi is learning the song: line ' + Math.min(all.length, all.filter(settled).length + 1) + ' of ' + all.length;
    }
    if (!failed && o.tell && text !== said) o.tell(said = text);
    if (c && c.loaded && !failed) keep(HAVE, man.version);
    if (settle) settle();
  }
  function send(it) {
    var g = got(it), pcm = new Float32Array(g.pcm.length);
    for (var i = 0; i < pcm.length; i++) pcm[i] = g.pcm[i] / 32768;
    var frame = Math.round(((it.t - run.t0) / run.rate - g.lead) * ctx.sampleRate);
    node.port.postMessage({ type: 'pcm', run: run.id, part: 'chiaki', frame: frame, more: false, gain: 1, pcm: pcm }, [pcm.buffer]);
  }

  // ready for Play: CHiAKi will be on time from the first line, or the default voice can start for it
  var settle = null, first = new Promise(function (resolve) {
    settle = function () {
      var soon = cached && !failed && crewOf && (!crewOf.known || crewOf.pace < 0.9) && performance.now() - born < PATIENCE * 1000;
      if (closed || onTime(current()) || stand && !soon || failed && !standing) resolve();
    };
  });
  await all.looked;
  await enlist();
  heard();
  var clock = setInterval(heard, 300);
  await first;
  clearInterval(clock); settle = null;

  var timer = 0;
  var voice = {
    data: data,
    play: function (sec, rate) {
      hush();
      all = lines(rate || 1);
      if (!all.length) return;
      run = { id: ++runs, a0: ctx.currentTime, t0: sec, rate: rate || 1, p: 0, mine: false, side: undefined, stand: false };
      node.port.postMessage({ type: 'anchor', run: run.id });
      if (ctx.state !== 'running') ctx.resume();
      gate.gain.cancelScheduledValues(ctx.currentTime);
      gate.gain.setTargetAtTime(1, ctx.currentTime, 0.01);
      run.p = current();
      if (!onTime(run.p)) callStandIn();
      if (stand && !(run.p < all.length && got(all[run.p]) && onTime(run.p))) { run.stand = true; stand.play(sec, run.rate); }
      this.tick();
      if (!timer) timer = setInterval(this.tick, 1000);
      // another speed: its lines may be here from before
      all.looked.then(enlist).then(heard);
    },
    tick: function () {
      if (!run) return;
      while (run.p < all.length) {
        var it = all[run.p], due = until(it), at = ctx.currentTime + due;
        if (due > DECIDE) break;
        var here_ = got(it);
        // nobody else to sing it: wait for CHiAKi, who joins in the middle of the line
        if (!here_ && !(stand && run.stand) && !failed && due + it.len > -0.2) { callStandIn(); break; }
        run.mine = !!here_ && (run.mine || !stand || onTime(run.p));
        if (run.mine) send(it);
        else if (stand && !run.stand) { run.stand = true; stand.play(here(), run.rate); }
        turn(!run.mine, at);
        run.p++;
        run.handed = at;
        heard();
      }
      if (run.stand && stand) {
        // from here on CHiAKi has the song: the default voice rests
        if (run.mine && ctx.currentTime > run.handed + 0.4 && onTime(run.p)) { run.stand = false; stand.stop(); }
        else stand.tick();
      }
    },
    stop: function () { clearInterval(timer); timer = 0; hush(); if (stand) stand.stop(); },
    close: function () {
      closed = true;
      clearInterval(timer); clearInterval(clock); timer = 0;
      hush();
      if (stand) stand.close();
      if (crewOf) crewOf.heard.delete(heard);
      if (side) side.disconnect();
      node.disconnect(); gain.disconnect();
      if (settle) settle();
      if (o.tell) o.tell('');
    },
    setVolume: function (v) { volume = v; gain.gain.setTargetAtTime(level(v), ctx.currentTime, 0.03); if (stand) stand.setVolume(v); },
    /** who sings now (the tests look) */
    get who() { return run && run.mine ? 'CHiAKi' : stand ? 'CHIMERA' : ''; },
    get rate() { return run ? run.rate : 1; }
  };
  function hush() {
    if (run && run.stand && stand) stand.stop();
    run = null;
    node.port.postMessage({ type: 'stop' });
    gate.gain.cancelScheduledValues(ctx.currentTime);
    gate.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
  }
  return voice;
}
