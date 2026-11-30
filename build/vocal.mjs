// The voice of the score player: every anthem's melody and words as the CHIMERA voice sings them.
//
//   node build/vocal.mjs <jobs.json> [--show <slug>]      (build.py runs it: build/.cache/vocal.json)
//
// A job (build.py vocal_job()) is one anthem: its melody (the guide notes, [start beat, end beat, MIDI pitch], the
// notes the melody page prints) and the lyric syllables on them (text, word end, line, notes). Out comes
// docs/<country>/<title>-vocal.json, which score.js sings with CHIMERA (docs/assets/js/vendor/chimera/, the voice in
// an AudioWorklet) when the reader turns Vocal on:
//   { v, lang, body: {female, child}, shift, notes: [[beat, beats, midi, syllable], ...] }
// `syllable` is a CHIMERA Syllable ({text, onset, nucleus, coda, melisma, wordEnd, phraseEnd}, IPA phonemes from
// build/g2p.mjs); `midi` is the pitch sung (the written pitch + shift: a man sings it an octave down). Notes without
// words (an instrumental passage of the melody) are not sung; an anthem with no words at all is sung on a vowel.
// The engine is the page's own wasm build; English is read with the CMU dictionary (build/chimera/cmudict.txt.gz).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { langOf, readPieces, unknown } from './g2p.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const WASM = join(HERE, '..', 'docs', 'assets', 'js', 'vendor', 'chimera', 'chimera.wasm');
const DICT = join(HERE, 'chimera', 'cmudict.txt.gz');

const mod = await WebAssembly.compile(readFileSync(WASM));
const x = (await WebAssembly.instantiate(mod, {})).exports;
const enc = new TextEncoder(), dec = new TextDecoder();
export function chimera(fn, args = {}) {
  const b = enc.encode(JSON.stringify({ fn, ...args }));
  const p = x.chimera_alloc(b.length);
  new Uint8Array(x.memory.buffer, p, b.length).set(b);
  const st = x.chimera_call(p, b.length);
  x.chimera_free(p, b.length);
  const v = JSON.parse(dec.decode(new Uint8Array(x.memory.buffer, x.chimera_result_ptr(), x.chimera_result_len())));
  if (st) throw new Error(`chimera ${fn}: ${v.error}`);
  return v;
}
chimera('g2pLoad', { text: gunzipSync(readFileSync(DICT)).toString() });

// the vowel an anthem without words is sung on: Spain's Marcha Real is sung "lo lo lo" by its crowds
const WORDLESS = { 'spain-anthem': { onset: [{ ipa: 'l' }], nucleus: { ipa: 'o', stress: 1 }, coda: [], text: 'lo' } };
const AH = { onset: [], nucleus: { ipa: 'ɑ', stress: 1 }, coda: [], text: 'ah' };
const BODIES = { female: { female: 1, child: 0 }, male: { female: 0, child: 0 } };
const RANGE = { female: [55, 79], male: [45, 67] };    // where each sings comfortably (MIDI): G3-G5, A2-G4

/** A woman at the written pitch, or a man an octave (or two) down, whichever leaves fewest notes out of range. */
function voiceFor(pitches) {
  let best = null;
  for (const [body, [lo, hi]] of Object.entries(RANGE)) {
    for (const shift of [0, -12, -24, 12]) {
      const out = pitches.filter((p) => p + shift < lo || p + shift > hi).length;
      const score = out + Math.abs(shift) / 12 * 0.02 * pitches.length + (body === 'male' ? 0.001 : 0);
      if (!best || score < best.score) best = { body, shift, score };
    }
  }
  return best;
}

const melisma = (s) => ({ text: '~', onset: [], nucleus: { ...s.nucleus }, coda: [], melisma: true });
const PUNCT = /[,.;:!?]\s*["”»)]*$/;

function sing(job) {
  const notes = job.notes;                          // [start, end, pitch] in beats, the guide's order
  const sung = new Map();                           // guide note index -> syllable
  const sylls = job.sung || [];
  let lang = null;
  if (!sylls.length) {
    const s = WORDLESS[job.slug] || AH;
    notes.forEach((n, i) => sung.set(i, { ...s, wordEnd: true, phraseEnd: false }));
  } else {
    // whole words (score syllables up to a word end), each read in its line's language
    let word = [];
    const flush = () => {
      if (!word.length) return;
      const l = langOf(job.slug, word[0].line);
      lang = lang || l;
      const read = readPieces(l, word.map((w) => w.text), chimera);
      let prev = null;
      word.forEach((w, k) => {
        const parts = read[k] || (prev ? { onset: [], nucleus: prev.nucleus, coda: [] } : { onset: [], nucleus: { ipa: 'ə', stress: 1 }, coda: [] });
        const head = { text: w.text, ...parts, wordEnd: k === word.length - 1, phraseEnd: !!(w.line_end || PUNCT.test(w.text)) };
        if (!read[k] && prev) head.melisma = true;
        prev = head;
        w.notes.forEach((ni, j) => sung.set(ni, j === 0 ? head : melisma(head)));
        // a held syllable: the word end and the breath come after its last note
        if (w.notes.length > 1) {
          const last = sung.get(w.notes[w.notes.length - 1]);
          last.wordEnd = head.wordEnd; last.phraseEnd = head.phraseEnd;
          head.wordEnd = false; head.phraseEnd = false;
        }
      });
      word = [];
    };
    for (const s of sylls) {
      word.push(s);
      if (s.word_end || s.line_end) flush();
    }
    flush();
  }
  const idx = [...sung.keys()].sort((a, b) => notes[a][0] - notes[b][0] || notes[b][2] - notes[a][2]);
  // one note at a time: of two starting together the higher (the tune), a note cut where the next begins
  const kept = [];
  for (const i of idx) {
    if (kept.length && Math.abs(notes[kept[kept.length - 1]][0] - notes[i][0]) < 1e-6) continue;
    kept.push(i);
  }
  const v = voiceFor(kept.map((i) => notes[i][2]));
  const out = kept.map((i, k) => {
    const [s, e, p] = notes[i];
    const next = k + 1 < kept.length ? notes[kept[k + 1]][0] : Infinity;
    return [round(s), round(Math.min(e, next) - s), p + v.shift, sung.get(i)];
  });
  // a held syllable whose notes are not all sung (a chord under it): no melisma starts a phrase
  for (let k = 0; k < out.length; k++) {
    const prevEnd = k ? out[k - 1][0] + out[k - 1][1] : -1;
    if (out[k][3].melisma && (k === 0 || out[k][0] - prevEnd > 0.01)) {
      const s = { ...out[k][3] };
      delete s.melisma;
      out[k][3] = s;
    }
  }
  return { v: 1, lang: lang || 'none', body: BODIES[v.body], shift: v.shift, notes: out };
}
const round = (t) => Math.round(t * 1e4) / 1e4;

function show(slug, data) {
  const lines = [];
  let cur = '';
  for (const [, , , s] of data.notes) {
    const ipa = s.melisma ? '~' : (s.onset.map((c) => c.ipa + (c.aspirated ? 'ʰ' : '')).join('') + s.nucleus.ipa
      + (s.nucleus.nasalized ? '̃' : '') + s.coda.map((c) => c.ipa).join(''));
    cur += `${s.text}[${ipa}]` + (s.wordEnd ? ' ' : '·');
    if (s.phraseEnd) { lines.push(cur.trim()); cur = ''; }
  }
  if (cur) lines.push(cur.trim());
  console.log(`== ${slug} (${data.lang}, ${data.body.female ? 'female' : 'male'} ${data.shift})\n` + lines.join('\n'));
}

const args = process.argv.slice(2);
const jobs = JSON.parse(readFileSync(args[0], 'utf8'));
const want = args.includes('--show') ? args[args.indexOf('--show') + 1] : null;
for (const job of jobs) {
  const data = sing(job);
  writeFileSync(job.out, JSON.stringify(data));
  if (want === job.slug || want === 'all') show(job.slug, data);
  else console.log(`vocal ${job.slug}: ${data.notes.length} notes, ${data.lang}, ${data.body.female ? 'female' : 'male'} ${data.shift ? data.shift : ''}`.trim());
}
if (unknown.size) console.log('letters no rule reads:', [...unknown].join(' '));
