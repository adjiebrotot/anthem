// Run with node build/check-g2p.mjs. These fixtures exercise the score's spelling
// and IPA paths without the orchestra checkout, a browser or a network connection.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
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
assert.deepEqual(vowels('id', 'de-ngan'), ['ə', 'a']);
assert.deepEqual(vowels('id', 'me-rah'), ['e', 'a']);
assert.deepEqual(vowels('id', 'Ben-de-ra-ku'), ['ə', 'e', 'a', 'u']);
assert.deepEqual(vowels('ms', 'mer-de-ka'), ['ə', 'e', 'a']);
assert.deepEqual(vowels('ms', 'se-le-sa'), ['ə', 'e', 'a']);
assert.deepEqual(vowels('ms', 'ne-ga-ra'), ['ə', 'a', 'a']);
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
assert.deepEqual(en('his', "tory's"), ['hɪs', 'tɹiz']);
assert.deepEqual(en('ev', 'ery'), ['ɛ', 'vɹi']);
assert.deepEqual(en('ev', 'er', 'y'), [null, null, null]);
console.log('sung pronunciation ok');

// CHiAKi, the second singer: each sound of every anthem's words has one in the voicebank, and a planned line holds every
// note, with its vowel on the beat.
const docs = new URL('../docs/', import.meta.url), man = JSON.parse(readFileSync(new URL('assets/chiaki/manifest.json', docs)));
// The voicebank shares phone numbers across languages. Check the second
// input too so Malay and Indonesian cannot silently switch accents.
for (const lang of ['ms', 'id']) {
  const ma = readPieces(lang, ['ma'])[0];
  const { words } = planLine([[0, 1, 64, ma]], lang, man, 0, () => 1, soundsOf);
  assert.deepEqual(words.map(w => w[3]), [[0, man.languages[lang]], [man.languages[lang]]]);
}
const english = (onset, coda) => soundsOf({
  onset: onset.map(ipa => ({ ipa })), nucleus: { ipa: 'ɛ' }, coda: coda.map(ipa => ({ ipa }))
}, 'en');
assert.deepEqual(english(['s', 't', 'ɹ'], []).onset, ['en/s', 'en/t', 'en/r']);
assert.deepEqual(english(['d', 'ɹ'], []).onset, ['en/d', 'en/r']);
assert.deepEqual(english([], ['t', 's']).coda, ['en/t', 'en/s']);
assert.deepEqual(english([], ['n', 'd', 'z']).coda, ['en/n', 'en/d', 'en/z']);
const shared = planLine([[0, 1, 64, { text: 'wo‿men' }]], 'zh', man, 0, () => 0.4, soundsOf);
assert.deepEqual(shared.notes, [[0.4, 64]]);
assert.deepEqual(shared.words.map(w => w[0]), [0, 0.2, 0.2]);
assert.deepEqual(shared.words.flatMap(w => w[2]), ['SP', 'zh/w', 'zh/uo', 'zh/m', 'zh/e', 'zh/N'].map(p => man.phonemes[p]));

// Start partway through multilingual tracks, where the first language in the file no longer applies.
for (const [file, text, lang, vowel] of [
  ['canada/o-canada-vocal.json', 'Ô', 'fr', 'fr/oh'],
  ['new-zealand/god-defend-new-zealand-aotearoa-vocal.json', 'God', 'en', 'en/aa'],
  ['south-africa/nkosi-sikelel-iafrika-die-stem-van-suid-afrika-vocal.json', 'Sounds', 'en', 'en/aw']
]) {
  const data = JSON.parse(readFileSync(new URL(file, docs)));
  const note = data.notes.find(n => n[3].text === text);
  const { words } = planLine([note], data.lang, man, 0, () => 1, soundsOf);
  assert.equal(words[1][2][0], man.phonemes[vowel], file);
  assert.equal(words[1][3][0], man.languages[lang], file);
}
const connected = [[0, 2, 64, {}], [2, 2, 65, { phraseEnd: true }], [4, 1, 67, {}]];
const split = phrasesOf(connected, b => b, false);
assert.equal(split[0][1][4], 1);
assert.equal(split[1][0][0], 4);
assert.equal(connected[1].length, 4);
assert.equal(phrasesOf(connected, b => b * 0.5, false).length, 1);
connected[2][3].melisma = true;
assert.equal(phrasesOf(connected, b => b, false).length, 1);

// Run the worker's signal controls without loading models or an audio context.
const worker = { self: {} };
runInNewContext(readFileSync(new URL('assets/js/chiaki-worker.js', docs), 'utf8'), worker);
const fps = man.rate / man.hop;
function transition(lang, phones, durations) {
  const ids = phones.map(p => man.phonemes[lang + '/' + p]);
  const cut = durations.slice();
  worker.limitConsonants(cut, [1, 64, ids, ids.map(() => man.languages[lang])], man, fps);
  assert.equal(cut.reduce((a, b) => a + b), durations.reduce((a, b) => a + b));
  return cut;
}
assert.deepEqual(transition('ms', ['a', 'h', 'k'], [28, 8, 10]), [36, 4, 6]);
assert.deepEqual(transition('id', ['a', 'h', 'k'], [28, 8, 10]), [28, 8, 10]);
assert.deepEqual(transition('ms', ['a', 'h'], [28, 8]), [28, 8]);
assert.deepEqual(transition('en', ['ow', 'k'], [94, 23]), [108, 9]);
assert.deepEqual(transition('zh', ['i', 'x'], [34, 17]), [40, 11]);
assert.deepEqual(transition('zh', ['i', 'j'], [34, 7]), [34, 7]);
for (let frames = 1; frames <= 120; frames++) {
  const cut = worker.shareFrames([0.01, 8, 5, 3], frames, fps);
  assert.equal(cut.reduce((a, b) => a + b), frames);
  assert.ok(cut[0] > 0 && cut.every(n => Number.isInteger(n) && n >= (frames >= 4 ? 1 : 0)));
  if (frames >= 20) assert.ok(cut[0] >= Math.round(0.09 * fps));
}
const air = new Float32Array(45).fill(-20);
worker.voiceVowels(air, [2, 2], [8, 3, 20, 2, 12], fps);
assert.ok(air[20] < air[11] && air[20] < air[30], 'the held vowel is less airy than its edges');
assert.ok(air[20] < -34 && air[20] > -40, 'a breathy hold has a voiced centre');
assert.ok(air.slice(0, 11).every(x => x === -20) && air.slice(31).every(x => x === -20), 'consonants and silence keep their air');
const soft = new Float32Array(16).fill(-45);
worker.voiceVowels(soft, [1, 1], [3, 13], fps);
assert.ok(soft.every(x => x === -45), 'a clear vowel keeps its original curve');
const base = new Float32Array(80).fill(67);
const sungPitch = base.map((x, i) => x + 0.3 * Math.sin(2 * Math.PI * i / 16));
sungPitch[0] -= 5;
const tuned = worker.inTune(sungPitch, base, [80], fps);
assert.ok(tuned[0] > 65 && tuned[0] < 67, 'a deep scoop still slides into the note');
assert.deepEqual(Array.from(tuned.slice(20)), Array.from(sungPitch.slice(20)), 'vibrato preserved');

let sung = 0, lines = 0;
for (const folder of readdirSync(docs, { withFileTypes: true }).filter((d) => d.isDirectory()))
  for (const file of readdirSync(new URL(folder.name + '/', docs)).filter((f) => /-vocal[^/]*\.json$/.test(f))) {
    const data = JSON.parse(readFileSync(new URL(`${folder.name}/${file}`, docs))), where = `${folder.name}/${file}`;
    for (const [, , , syl] of data.notes) {
      if (!syl.nucleus || syl.melisma) continue;
      const s = soundsOf(syl, data.lang, man.pinyin);
      assert.deepEqual(s.missed, [], `${where}: a sound of "${syl.text}" CHiAKi does not have (chiaki-words.js)`);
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
