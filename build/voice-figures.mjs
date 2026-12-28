// The data behind the pictures of /chiaki-chimera-vocal-generator/ (build/voice_art.py draws them): what the two singers
// really do with one line of "Advance Australia Fair", read from the engines the site ships.
//
//   (cd build && npm install)        # once
//   node build/voice-figures.mjs     # about 1 min -> build/voice-figures.json + docs/chiaki-chimera-vocal-generator/img/spectrum-*.png
//
// CHIMERA (in Node, docs/assets/js/vendor/chimera/chimera.wasm): the outlines of its mouth for a few sounds (its `frame` call),
// the moves it plans for the line and how its jaw, tongue and lips follow them (its telemetry), the width of the airway, and
// a few milliseconds of its sound; and, for the player of the page, its mouth 25 times a second through all four samples of
// samples.json, from the very moves vocal.js plans for them (raw in build/.cache/voices/, `$PY build/voice_art.py` packs them). CHiAKi (in Chromium, chiaki.js and its Worker): how long each sound lasts, the melody's
// curve, tension and breath, the spectrum from noise to the answer, and the wave. Nothing here is drawn by hand.
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import { LEAD_SOURCE, perform, VIBRATO } from '../docs/assets/js/vocal.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), DOCS = join(HERE, '..', 'docs'), CACHE = join(HERE, '.cache', 'voices');
const IMG = join(DOCS, 'chiaki-chimera-vocal-generator', 'img'), RATE = 44100;
const SLUG = 'australia', BEATS = [75, 83];                       // "Advance Australia fair!"
const page = readFileSync(join(DOCS, SLUG, 'index.html'), 'utf8');
const player = JSON.parse(/id="amPlayer">(.*?)<\/script>/s.exec(page)[1]);
const words = JSON.parse(readFileSync(join(DOCS, player.vocal), 'utf8'));
const line = words.notes.filter((n) => n[0] >= BEATS[0] && n[0] < BEATS[1]);
const sec = (b) => { let i = player.tempo.length - 1; while (i > 0 && player.tempo[i][0] > b) i--; return player.tempo[i][1] + (b - player.tempo[i][0]) * 60 / player.tempo[i][2]; };
const r = (x, d = 3) => +(+x).toFixed(d);

/* ------------------------------------------------------------------ CHIMERA */

let x;       // the engine's exports, of the singer made last
const mod = new WebAssembly.Module(readFileSync(join(DOCS, 'assets/js/vendor/chimera/chimera.wasm')));
// its Singer is the site's own (voice-worklet.js); what follows it there needs a browser
const Singer = new Function(readFileSync(join(DOCS, 'assets/js/voice-worklet.js'), 'utf8').split('if (typeof registerProcessor')[0] + ';return Singer')();
const call = (fn, args) => {
  const b = new TextEncoder().encode(JSON.stringify({ fn, ...args })), p = x.chimera_alloc(b.length);
  new Uint8Array(x.memory.buffer, p, b.length).set(b);
  const st = x.chimera_call(p, b.length);
  x.chimera_free(p, b.length);
  const v = JSON.parse(new TextDecoder().decode(new Uint8Array(x.memory.buffer, x.chimera_result_ptr(), x.chimera_result_len())));
  if (st) throw new Error(`${fn}: ${v.error}`);
  return v;
};
const NAMES = ['jaw', 'tbX', 'tbY', 'ttX', 'ttY', 'ttCurl', 'root', 'lipAp', 'lipProt', 'lipWidth', 'labiodental', 'velum', 'larynx', 'epilarynx', 'ventricular', 'lateral', 'dorsum'];
// the telemetry block: 16 numbers, then its arrays (crates/chimera/src/voice/human_voice.rs, TELE_HEADER)
const look = (s) => {
  const at = x.engine_telemetry(s.h), h = Array.from(new Float64Array(x.memory.buffer, at, 16)), [nA, nP, nO, nS] = h.slice(11, 15);
  const all = Array.from(new Float64Array(x.memory.buffer, at + 128, nA + nP + nO + 2 * (nP + nO) + 2 * nS));
  let o = 0;
  const take = (n) => all.slice(o, o += n);
  const artic = Object.fromEntries(take(nA).map((v, i) => [NAMES[i], v]));
  return { artic, ph: take(nP), or: take(nO), pressure: take(nP + nO), flow: take(nP + nO), glottis: take(nS), phLen: h[0], orLen: h[1], f0: h[3], noise: h[7], noiseNode: h[8] };
};
const VOICE = { ...LEAD_SOURCE, f0: 440 };
const pts = (a) => a.map((p) => [r(p.x), r(p.y)]);
const outlines = (f) => ({ tongue: pts(f.tongue), upperLip: pts(f.upperLip), lowerLip: pts(f.lowerLip), velum: pts(f.velum), upperTeeth: pts(f.upperTeeth), lowerTeeth: pts(f.lowerTeeth),
  jaw: pts(f.jawBone), epiglottis: pts(f.epiglottis), outer: pts(f.outer), inner: pts(f.inner), glottis: pts([f.glottis])[0], mid: f.grid.map((g) => [r(g.mid.x), r(g.mid.y), r(g.d)]) });

/** the mouth through one sample: what vocal.js sent its lead singer (`phrases`), sung again with a look at every 25th of a second */
function follow(body, phrases, from, seconds) {
  const FPS = 25, s = new Singer(mod, RATE);
  x = s.x;
  s.body(body); s.source(VOICE);
  const model = call('model', { body, sampleRate: RATE }), frames = [], shape = (b) => outlines(call('frame', { model: model.model, artic: b.artic }));
  let at = 0;                                          // samples of the file
  const end = Math.round(seconds * RATE), HOP = RATE / FPS;
  const run = (n) => {                                 // render n samples, looking when the clock passes a picture
    while (n > 0) {
      const next = frames.length * HOP, step = Math.max(1, Math.min(n, next > at ? next - at : HOP, 1024));
      const pcm = s.render(step); let e = 0;
      for (const v of pcm) e += v * v;
      at += step; n -= step;
      if (at >= frames.length * HOP && at >= 0 && at < end) { const b = look(s); frames.push({ ...shape(b), artic: b.artic, loud: r(Math.sqrt(e / step), 4), noise: r(b.noise, 4) }); }
    }
  };
  for (const p of phrases) {
    const start = p.frame - Math.round(from * RATE);
    if (start > at) run(start - at);
    if (!p.joined) s.stop();
    s.schedule(p.gestures, 0, !p.joined);
    run(p.frames);
  }
  run(end - at);
  return { fps: FPS, body: model.body, frames };
}

function chimera() {
  const body = { female: words.body.female, child: words.body.child };
  /** sing the notes ([{midi, beats (s), syl}]) and keep what the engine says every STEP samples */
  const STEP = 256;
  const sing = (notes, t0 = 0.4) => {
    const s = new Singer(mod, RATE);
    x = s.x;
    s.body(body);
    s.source(VOICE);
    const plan = call('planSong', { notes, options: { body, bpm: 60, t0, vibrato: VIBRATO } });
    perform(plan, words.lang, body.female);
    s.schedule(plan.gestures, 0, true);
    const n = Math.ceil((plan.end + 0.3) * RATE / STEP), pcm = new Float32Array(n * STEP), tele = [];
    for (let i = 0; i < n; i++) { pcm.set(s.render(STEP), i * STEP); tele.push({ t: (i + 1) * STEP / RATE, ...look(s) }); }
    return { plan, pcm, tele };
  };
  const at = (song, t) => song.tele[Math.min(song.tele.length - 1, Math.round(t * RATE / STEP))];
  const syl = (onset, nucleus) => ({ text: 'x', onset: onset.map((ipa) => ({ ipa, dur: 0.3 })), nucleus: { ipa: nucleus, stress: 1 }, coda: [], wordEnd: true, phraseEnd: true });
  const one = (onset, nucleus) => sing([{ midi: 57, beats: 1.4, syl: syl(onset, nucleus) }], 0.6);
  const HOLD = { m: [one(['m'], 'ɑ'), 0.45], ah: [one([], 'ɑ'), 1.2], ee: [one([], 'i'), 1.2], oo: [one([], 'u'), 1.2], s: [one(['s'], 'i'), 0.45] };
  const model = call('model', { body, sampleRate: RATE });
  const mouths = {};
  for (const [name, [song, t]] of Object.entries(HOLD)) {
    const b = at(song, t), f = call('frame', { model: model.model, artic: b.artic });
    mouths[name] = { artic: Object.fromEntries(Object.entries(b.artic).map(([k, v]) => [k, r(v)])), ...outlines(f) };
    console.log('mouth', name, JSON.stringify(mouths[name].artic), 'tightest', Math.min(...f.grid.map((g) => g.area)).toFixed(3));
  }
  // the airway from the vocal folds to the lips, and the folds' own opening, on "ah"
  const ah = at(HOLD.ah[0], HOLD.ah[1]), tube = { areas: ah.ph.concat(ah.or).map((v) => r(v)), length: r(ah.phLen + ah.orLen, 1), folds: ah.glottis.map((v) => r(v, 4)), f0: r(ah.f0, 1) };
  // 24 ms of sound: a vowel and an s
  const wave = ([song, t]) => { const a = Math.round(t * RATE), cut = song.pcm.slice(a, a + Math.round(0.024 * RATE)), top = Math.max(...cut.map(Math.abs)); return Array.from(cut, (v) => r(v / top)); };
  const sound = { ah: wave(HOLD.ah), s: wave(HOLD.s) };
  // the line: the planned moves and what the articulators do
  const song = sing(line.map((n) => ({ midi: n[2], beats: sec(n[0] + n[1]) - sec(n[0]), syl: n[3] })));
  const every = song.tele.filter((_, i) => i % 2 === 0);
  const tracks = { t: every.map((b) => r(b.t - 0.4)) };
  for (const k of ['jaw', 'ttY', 'tbY', 'lipAp', 'velum']) tracks[k] = every.map((b) => r(b.artic[k]));
  return { body: model.body, mouths, tube, sound, line: { tracks, segments: song.plan.segments,
    gestures: song.plan.gestures.filter((g) => ['jaw', 'ttY', 'tbY', 'lipAp', 'velum', 'abduction'].some((k) => k in g.targets)).map((g) => ({ label: g.label, t0: r(g.t0 - 0.4), t1: r(g.t1 - 0.4), rampIn: g.rampIn, rampOut: g.rampOut, targets: Object.keys(g.targets) })) } };
}

/* ------------------------------------------------------------------ CHiAKi */

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/', TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
/** its Worker, with a window into sing(): the same models and steps, and what each stage hands on kept beside the sound */
function opened(src) {
  const swap = (a, b) => { if (src.split(a).length !== 2) throw new Error('chiaki-worker.js changed: ' + a); src = src.replace(a, () => b); };
  swap('x = next; last = v; lastDt = dt;', "x = next; last = v; lastDt = dt; if (name === 'mel-step') self.seen.push(x);");
  swap("ask.x = f32(await flow('mel-step'", "self.seen = [Float32Array.from(first), mx]; ask.x = f32(await flow('mel-step'");
  swap('return { wave: wave, lead: lead / fps, f0: f0, durs: durs };', `var mels = [];
    for (i = 0; i < self.seen.length; i++) { ask.x = f32(self.seen[i], [1, 1, M.bins, frames]); mels.push((await run('mel-out', ask)).mel.data); }
    self.figure = { ids: ids, durs: durs, noteDur: noteDur, noteMidi: noteMidi, pitch: pitch.data, tension: air.tension.data, breath: air.breathiness.data, mels: mels, bins: M.bins, frames: frames, fps: fps, wave: wave, lead: lead / fps };
    return { wave: wave, lead: lead / fps, f0: f0, durs: durs };`);
  swap("var msg = { type: 'sung',", "var msg = { figure: self.figure, type: 'sung',");
  return src.replace(ORT, `http://localhost:${port}/__ort/`);
}
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  try {
    if (path === '/__voices') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!DOCTYPE html><title>voices</title>'); return; }
    if (path === '/assets/js/chiaki-worker.js') { const js = opened(readFileSync(join(DOCS, path), 'utf8')); res.writeHead(200, { 'content-type': TYPES['.js'] }); res.end(js); return; }
    let file = join(DOCS, normalize(path));
    if (path.startsWith('/__ort/')) {
      file = join(CACHE, 'ort', path.slice(7));
      if (!existsSync(file)) { mkdirSync(dirname(file), { recursive: true }); execFileSync('curl', ['-fsSL', '-o', file, ORT + path.slice(7)]); }
    }
    if (!statSync(file).isFile()) throw new Error('not a file');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch (e) { console.error(path, e.message); res.writeHead(404); res.end(); }
});
let port;

async function inPage({ data, tempo, rate }) {
  const beatToSec = (b) => { let i = tempo.length - 1; while (i > 0 && tempo[i][0] > b) i--; return tempo[i][1] + (b - tempo[i][0]) * 60 / tempo[i][2]; };
  const Hired = Worker;
  let done;
  const sung = new Promise((ok) => { done = ok; });
  Worker = class extends Hired { constructor(...a) { super(...a); this.addEventListener('message', (e) => { if (e.data.figure) done(e.data.figure); if (e.data.type === 'failed' || e.data.type === 'error') done(e.data); }); } };
  const ctx = new AudioContext({ sampleRate: rate }), V = await import('/assets/js/vocal.js'), C = await import('/assets/js/chiaki.js');
  await ctx.audioWorklet.addModule('/assets/js/voice-worklet.js');
  C.createVoice({ ctx, out: ctx.destination, volume: 0, worklet: '/assets/js/voice-worklet.js', worker: '/assets/js/chiaki-worker.js', words: '/assets/js/chiaki-words.js', manifest: '/assets/chiaki/manifest.json',
    data: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), beatToSec, phrasesOf: V.phrasesOf, at: () => beatToSec(data.notes[0][0]) - 5, rate: () => 1, tell: () => {} });
  const f = await sung;
  if (f.message) throw new Error(f.message);
  const plain = (a) => Array.from(a);
  return { ...f, pitch: plain(f.pitch), tension: plain(f.tension), breath: plain(f.breath), mels: f.mels.map(plain), wave: plain(f.wave) };
}

/* in the page: vocal.js plans a sample for Workers that only take notes of what they are asked to sing */
async function planned({ data, tempo, rate, start }) {
  const beatToSec = (b) => { let i = tempo.length - 1; while (i > 0 && tempo[i][0] > b) i--; return tempo[i][1] + (b - tempo[i][0]) * 60 / tempo[i][2]; };
  const secToBeat = (s) => { let i = tempo.length - 1; while (i > 0 && tempo[i][1] > s) i--; return tempo[i][0] + (s - tempo[i][1]) * tempo[i][2] / 60; };
  const asked = [];
  Worker = class {
    postMessage(m) {
      const say = (d) => setTimeout(() => this.onmessage({ data: d }), 0);
      if (m.type === 'init') say({ type: 'ready', block: 0.01 });
      if (m.type === 'phrase') { if (m.part === 'lead') asked.push({ gestures: m.gestures, frame: m.frame, frames: m.frames, joined: m.joined }); say({ type: 'pcm', id: m.id, frame: m.frame, first: true, last: true, more: false, pcm: new Float32Array(1) }); }
    }
    terminate() {}
  };
  const ctx = new AudioContext({ sampleRate: rate }), V = await import('/assets/js/vocal.js');
  await ctx.resume();
  const voice = await V.createVoice({ ctx, out: ctx.destination, volume: 0, wasm: '/assets/js/vendor/chimera/chimera.wasm', worklet: '/assets/js/voice-worklet.js',
    data: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), secToBeat, beatToSec });
  const lines = V.phrasesOf(data.notes, beatToSec, data.lang === 'en').length;
  voice.play(start, 1);
  while (asked.length < lines) { voice.tick(); await new Promise((ok) => setTimeout(ok, 50)); }       // it plans 20 s ahead of the clock
  return asked;
}
async function mouths(context) {
  const list = JSON.parse(readFileSync(join(HERE, 'samples.json'), 'utf8')), LEAD = list.lead, EARLY = 2;
  await Promise.all(list.samples.map(async (s) => {
    const d = JSON.parse(/id="amPlayer">(.*?)<\/script>/s.exec(readFileSync(join(DOCS, s.slug, 'index.html'), 'utf8'))[1]), all = JSON.parse(readFileSync(join(DOCS, d.vocal), 'utf8'));
    const data = { ...all, notes: all.notes.filter((n) => n[0] >= s.beats[0] && n[0] < s.beats[1]) };
    const secs = (b) => { let i = d.tempo.length - 1; while (i > 0 && d.tempo[i][0] > b) i--; return d.tempo[i][1] + (b - d.tempo[i][0]) * 60 / d.tempo[i][2]; };
    const tab = await context.newPage(), from = secs(data.notes[0][0]) - LEAD;
    await tab.goto(`http://localhost:${port}/__voices`);
    const phrases = await tab.evaluate(planned, { data, tempo: d.tempo, rate: RATE, start: from - EARLY });
    await tab.close();
    const m = follow({ female: all.body.female, child: all.body.child }, phrases, EARLY, s.seconds);
    writeFileSync(join(CACHE, `${s.slug}-mouth.json`), JSON.stringify(m));
    console.log('mouth of', s.slug, m.body.name, phrases.length, 'lines,', m.frames.length, 'pictures');
  }));
}

/** a grey picture whose lightness is its transparency (the page lays it over the singer's colour as a mask) */
function png(file, w, h, alpha) {
  const raw = Buffer.alloc((w * 2 + 1) * h);
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { raw[y * (w * 2 + 1) + 1 + i * 2] = 0; raw[y * (w * 2 + 1) + 2 + i * 2] = alpha(i, y); }
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b) >>> 0); return Buffer.concat([n, b, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 4;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

async function chiaki() {
  await new Promise((ok) => server.listen(0, ok));
  port = server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required'] }), tab = await browser.newPage();
  tab.on('console', (m) => { if (m.type() === 'error') console.log('  page:', m.text()); });
  await tab.goto(`http://localhost:${port}/__voices`);
  const f = await tab.evaluate(inPage, { data: { ...words, notes: line }, tempo: player.tempo, rate: RATE });
  await mouths(browser);
  await browser.close(); server.close();
  // Several languages share each phone ID. Show the English names for this
  // English line so "s" and "ey" do not appear as Korean "ss" and Chinese "ei".
  const man = JSON.parse(readFileSync(join(DOCS, 'assets/chiaki/manifest.json'), 'utf8'));
  const name = Object.fromEntries(Object.entries(man.phonemes)
    .filter(([k]) => !k.includes('/') || k.startsWith(words.lang + '/')).map(([k, v]) => [v, k]));
  // the spectrum at each stage, all on one scale (that of the finished one), 64 bands high
  const last = f.mels.at(-1), sorted = [...last].sort((a, b) => a - b), lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.998)], H = 64;
  const W = Math.floor(f.frames / 2);
  // of the rough sketch, the same under noise and the steps after it, the page shows four
  const shown = { sketch: 0, noise: 1, halfway: 1 + (f.mels.length - 2) / 2, done: f.mels.length - 1 };
  if (shown.halfway % 1) throw new Error('an odd number of steps has no middle');
  Object.entries(shown).forEach(([name, i]) => png(join(IMG, `spectrum-${name}.png`), W, H, (cx, cy) => {
    const mel = f.mels[i];
    let sum = 0;
    for (const dx of [0, 1]) for (const dy of [0, 1]) sum += mel[(cx * 2 + dx) * f.bins + (H - 1 - cy) * 2 + dy];
    return 17 * Math.round(15 * Math.max(0, Math.min(1, (sum / 4 - lo) / (hi - lo))));      // 16 greys: small files
  }));
  const hop = Math.floor(f.wave.length / 400), top = f.wave.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const wave = Array.from({ length: 400 }, (_, i) => { let a = 0, b = 0; for (let k = i * hop; k < (i + 1) * hop; k++) { a = Math.min(a, f.wave[k]); b = Math.max(b, f.wave[k]); } return [r(a / top), r(b / top)]; });
  console.log('chiaki', f.frames, 'frames,', f.mels.length, 'spectra');
  return { fps: f.fps, lead: r(f.lead, 4), sounds: f.ids.map((id, i) => [name[id], f.durs[i]]), notes: f.noteDur.map((d, i) => [d, f.noteMidi[i]]),
    pitch: f.pitch.map((v) => r(v, 2)), tension: f.tension.map((v) => r(v, 2)), breath: f.breath.map((v) => r(v, 2)), steps: f.mels.length - 2, wave };
}

mkdirSync(IMG, { recursive: true }); mkdirSync(CACHE, { recursive: true });
const out = { line: line.map((n) => [r(sec(n[0]) - sec(BEATS[0])), r(sec(n[0] + n[1]) - sec(n[0])), n[2], n[3].text]), chimera: chimera(), chiaki: await chiaki() };
writeFileSync(join(HERE, 'voice-figures.json'), JSON.stringify(out) + '\n');
