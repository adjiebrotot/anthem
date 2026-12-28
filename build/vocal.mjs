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

import { ipaTable, langOf, readIpaLine, readPieces, twoOnANote, unknown } from './g2p.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const WASM = join(HERE, '..', 'docs', 'assets', 'js', 'vendor', 'chimera', 'chimera.wasm');
const DICT = join(HERE, 'chimera', 'cmudict.txt.gz');
const IPA_DIR = join(HERE, 'ipa');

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

const melisma = (s) => ({ text: '~', onset: [], nucleus: { ...s.nucleus }, coda: [], melisma: true, lang: s.lang });
const PUNCT = /[,.;:!?]\s*["”»)]*$/;

function sing(job, report) {
  const notes = job.notes;                          // [start, end, pitch] in beats, the guide's order
  const sung = new Map();                           // guide note index -> syllable
  const sylls = job.sung || [];
  let lang = null;
  if (!sylls.length) {
    const s = WORDLESS[job.slug] || AH;
    notes.forEach((n, i) => sung.set(i, { ...s, wordEnd: true, phraseEnd: false }));
  } else {
    // a line with its IPA (build/ipa/<slug>.tsv, from Wikipedia) is read from it; the others word by word (score
    // syllables up to a word end), each read in its line's language
    const table = ipaTable(IPA_DIR, job.slug, readFileSync);
    let prev = null;
    const place = (group, read, lineLang, two = []) => {
      group.forEach((w, k) => {
        const parts = read[k] || (prev ? { onset: [], nucleus: prev.nucleus, coda: [] } : { onset: [], nucleus: { ipa: 'ə', stress: 1 }, coda: [] });
        const head = { text: w.text, ...parts, wordEnd: !!(w.word_end || w.line_end), phraseEnd: !!(w.line_end || PUNCT.test(w.text)) };
        // Preserve language changes for the voicebank even after a seek into a verse.
        if (lineLang !== lang) head.lang = lineLang;
        if (!read[k] && prev) head.melisma = true;
        if (two[k] && w.notes.length === 1) {     // two syllables on this note: `then` takes its second half
          const [a, b = a] = w.text.split(' ');
          prev = { ...head, text: b, ...two[k][1] };
          sung.set(w.notes[0], { text: a, ...two[k][0], wordEnd: a !== b, phraseEnd: false, then: prev });
          return;
        }
        prev = head;
        w.notes.forEach((ni, j) => sung.set(ni, j === 0 ? head : melisma(head)));
        // a held syllable: the word end and the breath come after its last note
        if (w.notes.length > 1) {
          const last = sung.get(w.notes[w.notes.length - 1]);
          last.wordEnd = head.wordEnd; last.phraseEnd = head.phraseEnd;
          head.wordEnd = false; head.phraseEnd = false;
        }
      });
    };
    const lines = [];
    for (const s of sylls) {
      if (!lines.length || lines[lines.length - 1][0].line !== s.line) lines.push([]);
      lines[lines.length - 1].push(s);
    }
    for (const line of lines) {
      const l = job.lang || langOf(job.slug, line[0].line);   // job.lang: words in another language (build/lyrics)
      lang = lang || l;
      const text = line.map((w) => w.text).join(' ');
      const ipa = job.lang ? null : table.get(text);
      const r = ipa && readIpaLine(ipa, line.map((w) => w.text), line.map((w) => !!(w.word_end || w.line_end)), l,
        (piece) => readPieces(l, [piece], chimera)[0]);
      if (ipa && !r) report.wrong.push(text);
      if (r) {
        report.ipa++;
        if (!r.exact) report.uneven.push(`${text} (${line.length} notes, ${r.n} IPA syllables)`);
        place(line, r.parts, l);
        continue;
      }
      report.rules++;
      let word = [];
      for (const w of line) {
        word.push(w);
        if (w.word_end || w === line[line.length - 1]) {
          const texts = word.map((x) => x.text);
          place(word, readPieces(l, texts, chimera), l, twoOnANote(l, texts));
          word = [];
        }
      }
    }
  }
  const idx = [...sung.keys()].sort((a, b) => notes[a][0] - notes[b][0] || notes[b][2] - notes[a][2]);
  // one note at a time: of two starting together the higher (the tune), a note cut where the next begins
  const kept = [];
  for (const i of idx) {
    if (kept.length && Math.abs(notes[kept[kept.length - 1]][0] - notes[i][0]) < 1e-6) continue;
    kept.push(i);
  }
  const v = voiceFor(kept.map((i) => notes[i][2]));
  const out = kept.flatMap((i, k) => {
    const [s, e, p] = notes[i];
    const next = k + 1 < kept.length ? notes[kept[k + 1]][0] : Infinity;
    const d = Math.min(e, next) - s, { then, ...syl } = sung.get(i);
    if (then) return [[round(s), round(d / 2), p + v.shift, syl], [round(s + d / 2), round(d / 2), p + v.shift, then]];
    return [[round(s), round(d), p + v.shift, syl]];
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
  const report = { ipa: 0, rules: 0, uneven: [], wrong: [] };
  const data = sing(job, report);
  data.ipa = report.ipa;
  writeFileSync(job.out, JSON.stringify(data));
  if (want === job.slug || want === 'all') show(job.slug, data);
  else console.log(`vocal ${job.slug}: ${data.notes.length} notes, ${data.lang}, ${data.body.female ? 'female' : 'male'}`
    + `${data.shift ? ' ' + data.shift : ''}, lines from IPA ${report.ipa} of ${report.ipa + report.rules}`
    + (report.uneven.length ? `\n  not one IPA syllable per note: ${report.uneven.join(' | ')}` : '')
    + (report.wrong.length ? `\n  IPA rejected (not this line): ${report.wrong.join(' | ')}` : ''));
}
if (unknown.size) console.log('letters no rule reads:', [...unknown].join(' '));
