// Run with node build/check-g2p.mjs. These fixtures exercise the score's spelling
// and IPA paths without the orchestra checkout, a browser or a network connection.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readIpaLine, readPieces, twoOnANote } from './g2p.mjs';
import { soundsOf } from '../docs/assets/js/chiaki-words.js';
import { octaveOf, planLine } from '../docs/assets/js/chiaki.js';
import { phrasesOf } from '../docs/assets/js/vocal.js';

function ipa(lang, text, line) {
  const pieces = text.split(' ');
  const result = readIpaLine(line, pieces, pieces.map(() => true), lang);
  assert.ok(result?.exact, text);
  return result.parts;
}

const vowels = (lang, word) => readPieces(lang, word.split('-')).map((s) => s.nucleus.ipa);
assert.deepEqual(vowels('id', 'In-do-ne-sia,'), ['i', 'o', 'e', 'ia']);
assert.deepEqual(vowels('id', 'Mer-de-ka!'), ['ə', 'e', 'a']);
assert.deepEqual(vowels('ms', 'Ne-ga-ra-ku'), ['ə', 'a', 'a', 'u']);

const phones = (cluster) => cluster.map((s) => s.ipa).join('');
const [liw] = ipa('fil', 'liw', 'lɪʊ');
assert.deepEqual([phones(liw.onset), liw.nucleus.ipa, phones(liw.coda)], ['l', 'ɪ', 'w']);
assert.deepEqual(ipa('sw', 'ngu ndu nzi', 'ᵑɡu ⁿdu ⁿzi').map((s) => phones(s.onset)), ['ŋg', 'nd', 'nz']);
const [mun, gu] = ipa('sw', 'Mun gu', 'mu.ᵑɡu');
assert.deepEqual([phones(mun.coda), phones(gu.onset)], ['ŋ', 'g']);

const [plain, strong] = ipa('ko-RR', 'Dong to', 'toŋ tʰo');
assert.equal(plain.onset[0].aspirated, false);
assert.equal(strong.onset[0].aspirated, true);
assert.equal(twoOnANote('ko-RR', ['ttago'])[0][0].onset[0].aspirated, false);
const [pen, thai] = ipa('th', 'pen thai', 'pēn tʰāj');
assert.equal(pen.onset[0].aspirated, false);
assert.equal(pen.voiceLag, undefined);
assert.equal(thai.voiceLag, 0.05);
assert.ok(thai.onsetShare > 0 && thai.onsetShare < 0.5);

// The Mandarin reader supplies timing alongside the consonant and vowel.
// Leave the available share of the previous note to the player.
const [cheng] = readPieces('zh', ['cheng!'], () => [{
  onset: [{ ipa: 'tʂ', aspirated: true }], nucleus: { ipa: 'ɤ' }, coda: [{ ipa: 'ŋ' }],
  voiceLag: 0.09, closing: 0.2, nasalLead: 0.6, onsetShare: 0.55
}]);
assert.deepEqual([cheng.voiceLag, cheng.closing, cheng.nasalLead, cheng.onsetShare], [0.09, 0.2, 0.6, undefined]);

// Pinyin with tone marks is read as pinyin without them; ü (with or without one) is the reader's v.
const asked = [];
readPieces('zh', ['Wǒ', 'zǔ', 'lǜ', 'nü', 'lè,'], (_fn, { text }) => (asked.push(text), [{ onset: [], nucleus: { ipa: 'a' }, coda: [] }]));
assert.deepEqual(asked, ['wo1', 'zu1', 'lv1', 'nv1', 'le1']);

// English words with a reading of their own, only where the score has as many syllables
const en = (...pieces) => readPieces('en', pieces, () => []).map((p) => p && phones(p.onset) + p.nucleus.ipa + phones(p.coda));
assert.deepEqual(en('Aus', 'tra', 'li', 'an"'), ['ɔ', 'stɹeɪ', 'li', 'ən']);
assert.deepEqual(en('Aus', 'tra', 'lian'), [null, null, null]);
assert.deepEqual(en('waltzed'), ['wɔltst']);
console.log('sung pronunciation ok');

// CHiAKi, the second singer: each sound of every anthem's words has one in the voicebank, and a planned line holds every
// note, with its vowel on the beat. A stray capital is not a sound of any language (Ghana's words have some): it is left out.
const docs = new URL('../docs/', import.meta.url), man = JSON.parse(readFileSync(new URL('assets/chiaki/manifest.json', docs)));
let sung = 0, lines = 0;
for (const folder of readdirSync(docs, { withFileTypes: true }).filter((d) => d.isDirectory()))
  for (const file of readdirSync(new URL(folder.name + '/', docs)).filter((f) => /-vocal[^/]*\.json$/.test(f))) {
    const data = JSON.parse(readFileSync(new URL(`${folder.name}/${file}`, docs))), where = `${folder.name}/${file}`;
    for (const [, , , syl] of data.notes) {
      if (!syl.nucleus || syl.melisma) continue;
      const s = soundsOf(syl, data.lang, man.pinyin);
      assert.deepEqual(s.missed.filter((x) => !/^[A-Z]/.test(x)), [], `${where}: a sound of "${syl.text}" CHiAKi does not have (chiaki-words.js)`);
      for (const p of [...s.onset, s.vowel, ...s.coda]) assert.ok(p in man.phonemes, `${where}: ${p} is not in the voicebank`);
      sung++;
    }
    const up = octaveOf(data.notes, data.shift || 0);
    for (const line of phrasesOf(data.notes, (b) => b * 0.6, data.lang === 'en')) {
      const plan = planLine(line, data.lang, man, up, (i) => line[i][1] * 0.6, soundsOf), sum = (a) => a.reduce((t, x) => t + x[0], 0);
      assert.equal(plan.notes.length, line.length, where);
      assert.ok(Math.abs(sum(plan.words) - sum(plan.notes)) < 0.01, `${where}: a line's words and notes are not equally long`);
      assert.ok(plan.words.every((w) => w[2].length && w[2].length === w[3].length), `${where}: a word with no sound`);
      lines++;
    }
  }
console.log(`CHiAKi has the sounds of all ${sung} syllables in ${lines} lines`);
