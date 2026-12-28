// The sung samples of /chiaki-chimera-vocal-generator/ (build/voices.py writes the page): the same lines of four anthems
// by CHIMERA and by CHiAKi, and the orchestra under them, rendered once here so a reader hears them at once.
//
//   (cd build && npm install)                 # once
//   node build/voice-samples.mjs [slug ...]   # all, or some of samples.json; about 10 min without a graphics card
//   node build/voice-samples.mjs --orchestra  # the orchestra alone (seconds)
//
// Both voices are made by the player's own code (docs/assets/js/vocal.js, chiaki.js) in Chromium, at normal speed, and
// recorded as they leave their effects, so a sample is what the Vocal button sings. The orchestra is rendered as in
// synth.mjs. Each file starts LEAD seconds before the first beat, so the three play in step. The two voices are brought to
// the same loudness (one gain for the whole file, nothing else), or the louder one would seem the better one.
// build/samples.json: the lines (beats of the score) and what is measured here (each singer's work per second of song).
// Needs ffmpeg and Playwright's Chromium. A quiet machine: the recording runs in real time.
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BasicMIDI, BasicSoundBank, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer } from 'spessasynth_core';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), DOCS = join(HERE, '..', 'docs'), CACHE = join(HERE, '.cache', 'voices');
const LIST = join(HERE, 'samples.json'), OUT = join(DOCS, 'chiaki-chimera-vocal-generator', 'audio');
const RATE = 44100, LEAD = 0.8, TAIL = 1.6, VOICE_LUFS = -19, ORCHESTRA_LUFS = -25;
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.html': 'text/html' };

/* the site, and the engine CHiAKi's Worker fetches from jsDelivr (Chromium may have no way out of a build machine) */
function ortFile(name) {
  const f = join(CACHE, 'ort', name);
  if (!existsSync(f)) { mkdirSync(dirname(f), { recursive: true }); execFileSync('curl', ['-fsSL', '-o', f, ORT + name]); }
  return f;
}
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  const head = (type) => res.writeHead(200, { 'content-type': type || 'application/octet-stream' });
  try {
    if (path === '/__voices') { head('text/html'); res.end('<!DOCTYPE html><title>voices</title>'); return; }
    const file = path.startsWith('/__ort/') ? ortFile(path.slice(7)) : join(DOCS, normalize(path));
    if (path === '/assets/js/chiaki-worker.js') { head(TYPES['.js']); res.end(readFileSync(file, 'utf8').replace(ORT, `http://localhost:${port}/__ort/`)); return; }
    if (!statSync(file).isFile()) throw new Error('not a file');
    head(TYPES[extname(file)]);
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, ok));
const port = server.address().port;

/* in the page: one voice sings the notes given, and what it plays is recorded */
async function sing({ who, data, tempo, from, seconds, rate }) {
  const beatToSec = (b) => { let i = tempo.length - 1; while (i > 0 && tempo[i][0] > b) i--; return tempo[i][1] + (b - tempo[i][0]) * 60 / tempo[i][2]; };
  const secToBeat = (s) => { let i = tempo.length - 1; while (i > 0 && tempo[i][1] > s) i--; return tempo[i][0] + (s - tempo[i][1]) * tempo[i][2] / 60; };
  const blob = (x, type) => URL.createObjectURL(new Blob([x], { type }));
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const ctx = new AudioContext({ sampleRate: rate }), out = ctx.createGain();
  await ctx.resume();
  await ctx.audioWorklet.addModule(blob(`registerProcessor('tape', class extends AudioWorkletProcessor {
    process(i) { const a = i[0]; if (a.length) this.port.postMessage([currentFrame, a[0].slice(), (a[1] || a[0]).slice()]); return true; } });`, 'text/javascript'));
  const tape = new AudioWorkletNode(ctx, 'tape', { channelCount: 2, channelCountMode: 'explicit' }), mute = ctx.createGain();
  mute.gain.value = 0;
  out.connect(tape).connect(mute).connect(ctx.destination);
  // what each singer took to sing, and whether anything came late
  const Hired = Worker, jobs = [];
  let work = 0, song = 0, solo = false, parts = new Set();
  Worker = class extends Hired {
    constructor(...a) { super(...a); let last = 0; this.addEventListener('message', (e) => {
      const m = e.data;
      if (m.type === 'sung') { work += m.took; song += m.seconds; jobs.push(m.seconds); }
      if (m.type === 'pcm') { const t = performance.now(); if (!m.first) { work += (t - last) / 1000; song += m.pcm.length / rate; } last = t; } }); }
  };
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (m, ...a) { if (m && m.type === 'solo') solo = true; if (m && m.type === 'pcm') parts.add(m.part); return post.call(this, m, ...a); };
  const V = await import('/assets/js/vocal.js'), url = blob(JSON.stringify(data), 'application/json');
  const start = from - 10;                         // music before the lines: time to sing them ahead
  let voice;
  if (who === 'chimera') {
    voice = await V.createVoice({ ctx, out, volume: 0.5, wasm: '/assets/js/vendor/chimera/chimera.wasm', worklet: '/assets/js/voice-worklet.js', data: url, secToBeat, beatToSec });
  } else {
    const C = await import('/assets/js/chiaki.js'), lines = V.phrasesOf(data.notes, beatToSec, data.lang === 'en').length;
    voice = await C.createVoice({ ctx, out, volume: 0.5, worklet: '/assets/js/voice-worklet.js', worker: '/assets/js/chiaki-worker.js', words: '/assets/js/chiaki-words.js',
      manifest: '/assets/chiaki/manifest.json', data: url, beatToSec, phrasesOf: V.phrasesOf, at: () => start, rate: () => 1, tell: (t, bad) => { if (bad) throw new Error(t); } });
    while (jobs.length < lines) await wait(200);   // every line sung before the tape runs
  }
  const got = [];
  tape.port.onmessage = (e) => got.push(e.data);
  await wait(300);
  const zero = ctx.currentTime + 0;
  voice.play(start, 1);
  const first = Math.round((zero + 10) * rate), frames = Math.round(seconds * rate);
  while (ctx.currentTime < zero + 10 + seconds + 0.3) { voice.tick(); await wait(25); }
  const pcm = new Float32Array(frames * 2);
  let filled = 0;
  for (const [at, l, r] of got) for (let i = 0; i < l.length; i++) {
    const k = at + i - first;
    if (k >= 0 && k < frames) { pcm[2 * k] = l[i]; pcm[2 * k + 1] = r[i]; filled++; }
  }
  if (filled !== frames) throw new Error(`the tape has holes: ${filled} of ${frames}`);
  if (solo) throw new Error('the second singer dropped out: run it on a quiet machine');
  const bytes = new Uint8Array(pcm.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return { pcm: btoa(s), pace: work / song, parts: [...parts] };
}

async function orchestra(d, from, seconds) {
  const buf = (p) => { const b = readFileSync(join(DOCS, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  await BasicSoundBank.isSF3DecoderReady;      // without it the samples are silent
  const synth = new SpessaSynthProcessor(RATE, { eventsEnabled: false });
  d.sf.forEach((f, i) => synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(buf(f)), 'am' + i));
  await synth.ready;
  synth.setSystemParameter?.('autoAllocateVoices', true);
  const seq = new SpessaSynthSequencer(synth);
  seq.skipToFirstNoteOn = false;
  seq.loadNewSongList([BasicMIDI.fromArrayBuffer(buf(d.midi), d.midi)]);
  seq.play();
  const a = Math.round(from * RATE), n = a + Math.round(seconds * RATE), left = new Float32Array(n), right = new Float32Array(n);
  for (let done = 0; done < n; done += 128) { seq.processTick(); synth.process(left, right, done, Math.min(128, n - done)); }
  const pcm = new Float32Array((n - a) * 2);
  for (let i = a; i < n; i++) { pcm[2 * (i - a)] = left[i]; pcm[2 * (i - a) + 1] = right[i]; }
  return Buffer.from(pcm.buffer);
}

/** one gain to the loudness asked for (less if that would clip), a fade at both ends, MP3 */
function publish(raw, seconds, lufs, out) {
  const input = ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', raw];
  const said = execFileSync('sh', ['-c', 'ffmpeg -hide_banner -nostats "$@" 2>&1', 'sh', ...input, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).split('Summary:')[1];
  const loud = +/I:\s+(-?[\d.]+) LUFS/.exec(said)[1], peak = +/Peak:\s+(-?[\d.]+) dBFS/.exec(said)[1], gain = lufs - loud;
  const short = Math.max(0, peak + gain + 1);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...input, '-af',
    `volume=${gain - short}dB,afade=t=in:d=0.15,afade=t=out:st=${seconds - 0.9}:d=0.9`, '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', out]);
  return { loud, peak, short };
}

const list = JSON.parse(readFileSync(LIST, 'utf8')), band = process.argv.includes('--orchestra'), only = process.argv.slice(2).filter((x) => x !== '--orchestra');
mkdirSync(CACHE, { recursive: true }); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext();         // CHiAKi's models stay in its Cache Storage from song to song
for (const s of list.samples.filter((x) => !only.length || only.includes(x.slug))) {
  const html = readFileSync(join(DOCS, s.slug, 'index.html'), 'utf8');
  const d = JSON.parse(/id="amPlayer">(.*?)<\/script>/s.exec(html)[1]), all = JSON.parse(readFileSync(join(DOCS, d.vocal), 'utf8'));
  const data = { ...all, notes: all.notes.filter((n) => n[0] >= s.beats[0] && n[0] < s.beats[1]) };
  const sec = (b) => { let i = d.tempo.length - 1; while (i > 0 && d.tempo[i][0] > b) i--; return d.tempo[i][1] + (b - d.tempo[i][0]) * 60 / d.tempo[i][2]; };
  const end = data.notes.at(-1), from = sec(data.notes[0][0]) - LEAD, seconds = Math.round((sec(end[0] + end[1]) + TAIL - from) * 100) / 100;
  s.seconds = seconds; s.pace = s.pace || {};
  for (const who of band ? [] : ['chimera', 'chiaki']) {
    const page = await context.newPage();
    page.on('console', (m) => { if (m.type() !== 'log') console.log('  page:', m.text()); });
    await page.goto(`http://localhost:${port}/__voices`);
    const r = await page.evaluate(sing, { who, data, tempo: d.tempo, from, seconds, rate: RATE });
    await page.close();
    const raw = join(CACHE, `${s.slug}-${who}.f32`);
    writeFileSync(raw, Buffer.from(r.pcm, 'base64'));
    s.pace[who] = Math.round(r.pace * 100) / 100;
    console.log(s.slug, who, `${seconds} s, ${s.pace[who]} s of work a second,`, r.parts.join('+'), publish(raw, seconds, VOICE_LUFS, join(OUT, `${s.slug}-${who}.mp3`)));
  }
  const raw = join(CACHE, `${s.slug}-orchestra.f32`);
  writeFileSync(raw, await orchestra(d, from, seconds));
  console.log(s.slug, 'orchestra', publish(raw, seconds, ORCHESTRA_LUFS, join(OUT, `${s.slug}-orchestra.mp3`)));
}
await browser.close();
server.close();
list.lead = LEAD;
writeFileSync(LIST, JSON.stringify(list, null, 1) + '\n');
