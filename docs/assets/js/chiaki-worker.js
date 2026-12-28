/* Anthem Madness: CHiAKi, the second singer of the Vocal menu, away from the page (chiaki.js starts this as a Worker).
   CHiAKi (DiffSinger) is a voicebank by Chiaki.C, chiaki.ch/en/character/chiaki, and its models run here, in the reader's
   browser, with ONNX Runtime Web: on the graphics card where the browser has WebGPU, else on the processor.
   Nothing is sent anywhere; the files are the static ones of /assets/chiaki/ (build/chiaki.py packs them).

   load   the models, in parts: kept in Cache Storage and checked against their hash, so a broken download goes on where
          it stopped and the next visit reads them from the disk
   sing   one phrase: how long each sound takes, the melody's curve, breath and tension, the spectrum (each by a few steps of
          a diffusion model), then the sound, in stretches; answered as 16-bit samples at the page's sample rate */
var ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
var CACHE = 'chiaki-voice';
var ort, man, base, gpu, sessions = {}, loading = null, spent = {};
var helpers = [];       // without a graphics card: more Workers of this file that only make sound, the longest part of the work

/* ------------------------------------------------------------------ the files */

function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
async function store() { try { return await caches.open(CACHE); } catch (e) { return null; } }

/** one file: from the cache, else from the network (kept), tried again after a short pause when the connection breaks */
async function get(cache, url, sha, step) {
  var hit = cache && await cache.match(url).catch(function () {});
  if (hit) { var old = await hit.arrayBuffer(); step(old.byteLength); return old; }
  for (var turn = 0; ; turn++) {
    var got = 0;
    try {
      var res = await fetch(url, { cache: cache ? 'no-store' : 'default' });
      if (!res.ok) throw new Error(url.split('/').pop() + ': ' + res.status);
      var chunks = [], reader = res.body.getReader(), r;
      while (!(r = await reader.read()).done) { chunks.push(r.value); got += r.value.length; step(r.value.length); }
      var buf = await new Blob(chunks).arrayBuffer();
      if (sha) {
        var hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), function (b) { return (b + 256).toString(16).slice(1); }).join('');
        if (hash !== sha) throw new Error('a file arrived damaged');
      }
      if (cache) await cache.put(url, new Response(buf)).catch(function () { cache = null; });    // no room: sing without keeping it
      return buf;
    } catch (e) {
      step(-got);
      if (turn >= 4) throw e;
      await wait(800 * Math.pow(2, turn));
    }
  }
}
async function unpack(bufs) {
  var plain = new Blob(bufs).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(plain).arrayBuffer());
}

async function hasGpu() {
  try { return !!(navigator.gpu && await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })); } catch (e) { return false; }
}

/* The encoders run once a phrase: on the processor, their weights left at 8 bits (little memory). The steps and the
   sound run many times: on the graphics card, or on the processor with their weights as plain floats. */
var HEAVY = /-step$|^sound$/;
async function start(name, bytes) {
  var heavy = HEAVY.test(name);
  sessions[name] = await ort.InferenceSession.create(bytes, {
    executionProviders: heavy && gpu ? ['webgpu', 'wasm'] : ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3,
    extra: heavy ? { session: { disable_quant_qdq: '1' } } : {}
  });
}

async function engineOf(wasm) {
  ort = await import(ORT + (gpu ? 'ort.webgpu.min.mjs' : 'ort.wasm.min.mjs'));
  ort.env.wasm.numThreads = 1;       // more need a page cut off from other sites (COOP and COEP), which the ads are not
  ort.env.wasm.wasmPaths = ORT;
  ort.env.wasm.wasmBinary = wasm;
  if (gpu) ort.env.webgpu.powerPreference = 'high-performance';
}
function callHelpers(wasm, bytes) {
  var n = Math.min(3, (navigator.hardwareConcurrency || 2) - 2);
  if (navigator.deviceMemory < 4) n = 0;
  for (var i = 0; i < n; i++) {
    (function (w) {
      var one = { run: function (feeds) { return new Promise(function (yes, no) { one.yes = yes; one.no = no; w.postMessage({ type: 'part', feeds: feeds }); }); } };
      w.onmessage = function (e) {
        if (e.data.wave) one.yes(e.data.wave); else if (e.data.ready) helpers.push(one); else gone();
      };
      // one that fails is let go, and its stretch goes to the others
      function gone() { helpers = helpers.filter(function (x) { return x !== one; }); w.terminate(); if (one.no) one.no(new Error('a helper stopped')); }
      w.onerror = function (e) { e.preventDefault(); gone(); };
      w.postMessage({ type: 'help', wasm: wasm, bytes: bytes });
    })(new Worker(self.location.href, { type: 'module' }));
  }
}

function load(m) {
  if (loading) return loading;
  return loading = (async function () {
    base = m.base; man = m.manifest;
    gpu = m.gpu !== false && await hasGpu();
    var cache = await store(), files = Object.keys(man.files), done = 0, told = 0;
    var engine = ORT + (gpu ? 'ort-wasm-simd-threaded.asyncify' : 'ort-wasm-simd-threaded') + '.wasm';
    var step = function (n) {
      done += n;
      var now = performance.now();
      if (now - told > 150 || done >= man.bytes) { told = now; self.postMessage({ type: 'load', done: Math.min(done, man.bytes), total: man.bytes }); }
    };
    // the engine and the parts, a few at a time
    var queue = [], got = {};
    files.forEach(function (f) { got[f] = []; man.files[f].parts.forEach(function (p, i) { queue.push([f, i, p]); }); });
    var wasm = get(cache, engine, '', function () {});
    wasm.catch(function () {});
    var lane = async function () {
      for (var q; (q = queue.shift());) got[q[0]][q[1]] = await get(cache, base + q[2][0], q[2][2], step);
    };
    await Promise.all([lane(), lane(), lane()]);
    self.postMessage({ type: 'load', done: man.bytes, total: man.bytes });
    wasm = await wasm;
    await engineOf(wasm);
    for (var i = 0; i < files.length; i++) {
      var bytes = await unpack(got[files[i]]);
      got[files[i]] = null;
      if (files[i] === 'sound' && !gpu) callHelpers(wasm, bytes);
      await start(files[i], bytes);
      self.postMessage({ type: 'start', done: i + 1, total: files.length });
    }
    // what an older version of the voice or of the engine left
    if (cache) {
      var keep = {};
      files.forEach(function (f) { man.files[f].parts.forEach(function (p) { keep[new URL(base + p[0], self.location).href] = 1; }); });
      (await cache.keys()).forEach(function (k) { if (!keep[k.url] && k.url.indexOf(ORT)) cache.delete(k); });
    }
  })().catch(function (e) { loading = null; throw e; });
}

/* ------------------------------------------------------------------ one phrase */

function i64(a) { return new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1, a.length]); }
function f32(a, dims) { return new ort.Tensor('float32', a, dims || [1, a.length]); }
function fill(n, v) { return new Float32Array(n).fill(v); }
function bools(n, dims) { return new ort.Tensor('bool', new Uint8Array(n).fill(1), dims); }
function speaker(n) {
  var one = Float32Array.from(man.speaker), all = new Float32Array(n * one.length);
  for (var i = 0; i < n; i++) all.set(one, i * one.length);
  return f32(all, [1, n, one.length]);
}
/** the inputs a model has, of those given (cutting left some models without a use for all of them) */
async function run(name, feeds) {
  var s = sessions[name], own = {};
  s.inputNames.forEach(function (k) { own[k] = feeds[k]; });
  var t = performance.now(), out = await s.run(own);
  spent[name] = (spent[name] || 0) + performance.now() - t;
  return out;
}
// the same phrase always gets the same noise, so it sounds the same each time
function noise(seed) {
  var a = seed >>> 0, spare = null;
  function u() {
    a = (a + 0x6d2b79f5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  var normal = function () {
    if (spare !== null) { var s = spare; spare = null; return s; }
    var r = Math.sqrt(-2 * Math.log(1 - u())), w = 2 * Math.PI * u();
    spare = r * Math.sin(w);
    return r * Math.cos(w);
  };
  normal.flat = u;
  normal.array = function (n, k) { var x = new Float32Array(n); for (var i = 0; i < n; i++) x[i] = normal() * k; return x; };
  return normal;
}
/** from noise to the answer along the model's flow, in `n` steps of second order (Adams-Bashforth: the last step's direction
 *  bends this one), which needs about a third of the plain steps for the same result; `late`: shorter steps at the end */
async function flow(name, x, dims, cond, t0, n, late) {
  var last = null, lastDt = 0;
  var at = function (i) { var u = i / n; return t0 + (1 - t0) * (late ? 1 - Math.pow(1 - u, 1.5) : u); };
  for (var i = 0; i < n; i++) {
    var t = at(i), dt = at(i + 1) - t;
    var y = (await run(name, { x: f32(x, dims), t: f32([t], [1]), dt: f32([1], [1]), cond: cond })).y.data;
    var r = last ? dt / lastDt / 2 : 0, next = new Float32Array(x.length), v = new Float32Array(x.length);
    for (var k = 0; k < x.length; k++) {
      v[k] = y[k] - x[k];
      next[k] = x[k] + dt * (last ? (1 + r) * v[k] - r * last[k] : v[k]);
    }
    x = next; last = v; lastDt = dt;
  }
  return x;
}

/** The model sings freely, and some notes then sit a semitone or more off: in the middle of a note its drift from the written
 *  one (`base`; a quarter of a second's average, so vibrato does not count) is held to DRIFT semitones. Glides between notes stay. */
function inTune(pitch, base, noteDur, fps) {
  var DRIFT = 0.25, n = pitch.length, half = Math.round(0.125 * fps), sum = new Float64Array(n + 1), out = new Float32Array(n), i, a = 0;
  for (i = 0; i < n; i++) sum[i + 1] = sum[i] + pitch[i] - base[i];
  noteDur.forEach(function (d) {
    for (i = a; i < Math.min(n, a + d); i++) {
      var lo = Math.max(0, i - half), hi = Math.min(n, i + half + 1), off = (sum[hi] - sum[lo]) / (hi - lo);
      var hold = Math.max(0, Math.min(1, ((i - a) / fps - 0.05) / 0.1, (a + d - i) / fps / 0.05));
      // The network sometimes scoops into an exposed vowel from a fourth below.
      // Limit those excursions relative to its *sliding* baseline, leaving small
      // deviations and vibrato alone. A gradual knee avoids flat-topped bends.
      var delta = pitch[i] - base[i] - hold * Math.sign(off) * Math.max(0, Math.abs(off) - DRIFT);
      var excess = Math.abs(delta) - 0.55, room = 1.35 - 0.85 * hold;
      out[i] = excess <= 0 ? base[i] + delta : base[i] + Math.sign(delta) * (0.55 + room * Math.tanh(excess / room));
    }
    a += d;
  });
  for (i = a; i < n; i++) out[i] = pitch[i];
  return out;
}

// Spend exactly the frames between two beats. The first phone is the sung
// vowel. A cluster following a short vowel can otherwise leave it just 12 ms.
function shareFrames(pred, frames, fps) {
  var n = pred.length, cut = [], left = frames, weight = pred.reduce(function (a, b) { return a + b; }, 0);
  if (frames <= n) return pred.map(function (_, i) { return i < frames ? 1 : 0; });
  var vowel = Math.min(Math.round(0.09 * fps), Math.round(frames * 0.48));
  for (var i = 0; i < n; i++) {
    var want = Math.round(left * pred[i] / weight);
    // Reserve a frame per remaining phone when possible, even at 1.25x.
    var room = Math.max(0, left - (n - i - 1));
    var take = Math.min(room, Math.max(i ? 1 : vowel, want));
    cut.push(take);
    weight -= pred[i]; left -= take;
  }
  return cut;
}

// A length prediction for a held note can stretch the following unvoiced
// consonant to a quarter second. Limit noisy transitions in seconds. The
// phone IDs alone are ambiguous across languages, so use both model inputs.
function limitConsonants(cut, word, bank, fps) {
  var p = bank.phonemes, l = bank.languages;
  for (var i = 1; i < cut.length; i++) {
    var id = word[2][i], lang = word[3][i], limit = 0;
    if (lang === l.ms) {
      // Malay stops have short releases. Keep final h before another
      // consonant audible without turning it into a separate breath.
      if (id === p['ms/h'] && i + 1 < cut.length) limit = 0.045;
      if (id === p['ms/p'] || id === p['ms/t'] || id === p['ms/k']) limit = 0.075;
    } else if (lang === l.en) {
      if (id === p['en/p'] || id === p['en/t'] || id === p['en/k']) limit = 0.11;
      if (id === p['en/s'] || id === p['en/sh']) limit = 0.14;
    } else if (lang === l.zh) {
      // Keep the aspiration contrast between Mandarin q and j.
      if (id === p['zh/x'] || id === p['zh/sh'] || id === p['zh/s']) limit = 0.125;
      if (id === p['zh/q'] || id === p['zh/ch'] || id === p['zh/c']) limit = 0.145;
    }
    if (limit) {
      var spare = Math.max(0, cut[i] - Math.round(limit * fps));
      cut[i] -= spare;
      cut[0] += spare;
    }
  }
}

// The variance network often hits its breathiness ceiling (-20 dB) for
// entire syllables. Pull very airy vowels toward a clearer singing tone
// while preserving dynamics in quieter vowels and leaving consonants alone.
function voiceVowels(air, div, durs, fps) {
  var at = 0, phone = 0;
  div.forEach(function (count, word) {
    var len = durs[phone];
    if (word) for (var j = 0; j < len; j++) {
      var edge = Math.min(1, (j + 0.5) / (fps * 0.026), (len - j - 0.5) / (fps * 0.042));
      var b = air[at + j];
      air[at + j] -= (0.32 + 0.68 * edge) * Math.max(0, b + 40) * 0.82;
    }
    for (var k = 0; k < count; k++) at += durs[phone++];
  });
}

/** m.words: [[seconds, tone, [phoneme id ...], [language id ...]] ...], from vowel to vowel: the first holds the sounds before the
 *  first beat, its silence first; m.notes: [[seconds, midi] ...] from the first beat. */
async function sing(m) {
  var fps = man.rate / man.hop, rnd = noise(m.seed), words = m.words, steps = gpu ? { pitch: 6, tension: 6, breath: 10, mel: 6 } : { pitch: 5, tension: 5, breath: 7, mel: 4 };
  var ids = [], langs = [], div = [], tones = [];
  words.forEach(function (w) { ids = ids.concat(w[2]); langs = langs.concat(w[3]); div.push(w[2].length); w[2].forEach(function () { tones.push(w[1]); }); });
  // in frames, rounded at the borders so the beats stay where they are; the first word gets half a second to show its lengths
  var HEAD = 43, SILENT = 8, TAIL = 12, at = 0, edges = [0];
  words.slice(1).forEach(function (w) { at += w[0]; edges.push(Math.round(at * fps)); });
  var long = [HEAD];
  for (var i = 1; i < edges.length; i++) long.push(Math.max(1, edges[i] - edges[i - 1]));
  var pred = (await run('dur', { tokens: i64(ids), languages: i64(langs), word_div: i64(div), word_dur: i64(long), ph_midi: i64(tones), spk_embed: speaker(ids.length) })).ph_dur_pred.data;
  // each word's sounds share its time as the model says; the first one's consonants keep theirs, after a short silence
  var durs = [], p = 0, lead = SILENT;
  words.forEach(function (w, wi) {
    var n = w[2].length, d = Array.from(pred.slice(p, p + n), function (x) { return Math.max(x, 0.01); }), k;
    p += n;
    if (!wi) {
      for (k = 1; k < n; k++) { d[k] = Math.max(2, Math.round(d[k])); lead += d[k]; }
      d[0] = SILENT;
      durs = durs.concat(d);
      return;
    }
    var cut = shareFrames(d, long[wi], fps);
    limitConsonants(cut, w, man, fps);
    durs = durs.concat(cut);
  });
  ids.push(m.silence); langs.push(0); durs.push(TAIL);
  var frames = durs.reduce(function (a, b) { return a + b; }, 0);
  var noteDur = [lead], noteMidi = [m.notes[0][1]], nat = 0, prev = 0;
  m.notes.forEach(function (n) { nat += n[0]; var e = Math.round(nat * fps); noteDur.push(Math.max(1, e - prev)); noteMidi.push(n[1]); prev = e; });
  noteDur.push(TAIL); noteMidi.push(m.notes[m.notes.length - 1][1]);
  noteDur[noteDur.length - 1] += frames - noteDur.reduce(function (a, b) { return a + b; }, 0);

  var tokens = i64(ids), languages = i64(langs), ph = i64(durs), who = speaker(frames), P = man.pitch, T = man.tension, B = man.breath, M = man.mel;
  var pin = await run('pitch-in', { tokens: tokens, languages: languages, ph_dur: ph, note_midi: f32(Float32Array.from(noteMidi)), note_dur: i64(noteDur),
    pitch: f32(fill(frames, 60)), expr: f32(fill(frames, 1)), retake: bools(frames, [1, frames]), spk_embed: who });
  var px = await flow('pitch-step', rnd.array(P.bins * frames, P.noise), [1, 1, P.bins, frames], pin.cond, 0, steps.pitch);
  var pitch = (await run('pitch-out', { x: f32(px, [1, 1, P.bins, frames]), base: pin.base })).pitch;
  pitch = f32(inTune(pitch.data, pin.base.data, noteDur, fps));

  var vin = await run('variance-in', { tokens: tokens, languages: languages, ph_dur: ph, pitch: pitch, breathiness: f32(fill(frames, 0)), tension: f32(fill(frames, 0)),
    retake: bools(frames * 2, [1, frames, 2]), spk_embed: who });
  var tx = await flow('tension-step', rnd.array(T.bins * frames, T.noise), [1, 1, T.bins, frames], vin.tension_cond, 0, steps.tension);
  var bx = await flow('breath-step', rnd.array(B.bins * frames, B.noise), [1, 1, B.bins, frames], vin.breath_cond, 0, steps.breath);
  var air = await run('variance-out', { pitch: pitch, tension_x: f32(tx, [1, 1, T.bins, frames]), breath_x: f32(bx, [1, 1, B.bins, frames]) });
  voiceVowels(air.breathiness.data, div, durs, fps);

  var f0 = Float32Array.from(pitch.data, function (s) { return 440 * Math.pow(2, (s - 69) / 12); });
  var ask = { tokens: tokens, languages: languages, durations: ph, f0: f32(f0), tension: air.tension, breathiness: air.breathiness, gender: f32(fill(frames, 0)),
    velocity: f32(fill(frames, 1)), spk_embed: who, depth: new ort.Tensor('float32', [man.depth], []) };
  var min = await run('mel-in', ask), t0 = min.t0.data[0], first = min.first.data, mx = rnd.array(M.bins * frames, (1 - t0) * M.noise);
  for (i = 0; i < mx.length; i++) mx[i] += t0 * first[i];
  ask.x = f32(await flow('mel-step', mx, [1, 1, M.bins, frames], min.cond, t0, steps.mel, true), [1, 1, M.bins, frames]);
  var mel = (await run('mel-out', ask)).mel.data;
  var wave = await sound(mel, f0, frames, rnd);
  return { wave: wave, lead: lead / fps, f0: f0, durs: durs };
}

/** the vocoder: a buzz with the melody's pitch (made here for the whole phrase, so its wave runs on), shaped by the spectrum a
 *  stretch at a time, each with some of its neighbours' frames on both sides */
async function sound(mel, f0, frames, rnd) {
  var hop = man.hop, S = man.source, bins = man.mel.bins, n = frames * hop, src = new Float32Array(n), phase = 0, w = 2 * Math.PI, i, k;
  var from = S.mix.map(function (x, h) { return h ? rnd.flat() : 0; }), hiss = Math.hypot.apply(null, S.mix);
  for (i = 0; i < n; i++) {
    // Interpolate between frame centres. A staircase in frequency puts
    // sidebands on fast slides and vibrato even with continuous phase.
    var pos = (i + 0.5) / hop - 0.5, frame = Math.floor(pos);
    var hz = frame < 0 ? f0[0] : frame + 1 >= frames ? f0[frames - 1] :
      f0[frame] + (pos - frame) * (f0[frame + 1] - f0[frame]);
    phase += hz / man.rate;
    phase -= Math.floor(phase);
    var y = hiss * 0.003 * rnd();
    for (k = 0; k < S.mix.length; k++) y += S.mix[k] * 0.1 * Math.sin(w * ((k + 1) * phase + from[k]));
    src[i] = Math.tanh(y + S.bias);
  }
  var out = new Float32Array(n), LONG = 160, SIDE = 16, parts = [];
  for (var a = 0; a < frames; a += LONG) parts.push(a);
  async function lane(make) {
    for (var a; (a = parts.shift()) !== undefined;) {
      var lo = Math.max(0, a - SIDE), hi = Math.min(frames, a + LONG + SIDE), len = hi - lo, part = new Float32Array(bins * len);
      for (var i = 0; i < len; i++) for (var k = 0; k < bins; k++) part[k * len + i] = mel[(lo + i) * bins + k];
      var feeds = { mel: part, source: src.slice(lo * hop, hi * hop), len: len }, wave;
      try { wave = await make(feeds); } catch (e) { if (make === shape) throw e; parts.push(a); return; }
      var end = Math.min(frames, a + LONG);
      out.set(wave.subarray((a - lo) * hop, (end - lo) * hop), a * hop);
    }
  }
  await Promise.all(helpers.map(function (h) { return lane(h.run); }).concat(lane(shape)));
  if (parts.length) await lane(shape);
  return out;
}
async function shape(m) {
  return (await run('sound', { mel: f32(m.mel, [1, m.mel.length / m.len, m.len]), source: f32(m.source, [1, 1, m.source.length]) })).wave.data;
}

/** to the page's sample rate (a windowed sinc), eased in and out, as 16-bit samples */
function finish(wave, rate) {
  var from = man.rate, n = Math.floor(wave.length * rate / from), out = new Int16Array(n), i, k;
  var cut = Math.min(1, rate / from) * 0.97, HALF = 16, edge = Math.round(rate * 0.01), SUB = 512, table = new Float32Array((HALF * 2 + 1) * SUB + 1);
  for (i = 0; i < table.length; i++) {
    var x = i / SUB - HALF, s = x ? Math.sin(Math.PI * x * cut) / (Math.PI * x) : cut;
    table[i] = Math.abs(x) < HALF ? s * (0.5 + 0.5 * Math.cos(Math.PI * x / HALF)) : 0;
  }
  for (i = 0; i < n; i++) {
    var y = 0;
    if (rate === from) y = wave[i];
    else {
      var at = i * from / rate, near = Math.floor(at), frac = at - near;
      for (k = 1 - HALF; k <= HALF; k++) {
        var v = wave[near + k];
        if (v) y += v * table[Math.round((k - frac + HALF) * SUB)];
      }
    }
    y *= Math.min(1, i / edge, (n - 1 - i) / edge);
    out[i] = Math.max(-1, Math.min(1, y)) * 32767;
  }
  return out;
}

/* ------------------------------------------------------------------ the page's messages, one after the other */

var chain = Promise.resolve();
self.onmessage = function (e) {
  var m = e.data;
  if (m.type === 'help') {
    gpu = false;
    engineOf(m.wasm).then(function () { return start('sound', m.bytes); }).then(function () { self.postMessage({ ready: true }); })
      .catch(function () { self.postMessage({ stopped: true }); });
    return;
  }
  if (m.type === 'part') {
    shape(m.feeds).then(function (wave) { self.postMessage({ wave: wave }, [wave.buffer]); }).catch(function () { self.postMessage({ stopped: true }); });
    return;
  }
  if (m.type === 'load') {
    load(m).then(function () { self.postMessage({ type: 'ready', gpu: gpu }); }, function (err) { self.postMessage({ type: 'error', message: String(err && err.message || err), gpu: gpu && !!ort }); });
  } else if (m.type === 'sing') {
    chain = chain.then(function () { return loading; }).then(async function () {
      spent = {};
      var t = performance.now(), r = await sing(m), loud = 0;
      // some graphics drivers answer with nothing or with nonsense
      for (var i = 0; i < r.wave.length; i += 7) loud += r.wave[i] * r.wave[i];
      loud = Math.sqrt(loud / r.wave.length * 7);
      if (!(loud > 0.001 && loud < 1)) throw new Error('no sound came out');
      var pcm = finish(r.wave, m.rate);
      var msg = { type: 'sung', id: m.id, pcm: pcm, lead: r.lead, took: (performance.now() - t) / 1000, seconds: r.wave.length / man.rate };
      if (m.debug) { msg.f0 = r.f0; msg.durs = r.durs; msg.spent = spent; msg.helpers = helpers.length; }
      self.postMessage(msg, [pcm.buffer]);
    }).catch(function (err) { self.postMessage({ type: 'failed', id: m.id, message: String(err && err.message || err) }); });
  }
};
