// Run with node build/check-g2p.mjs. These fixtures exercise the score's spelling
// and IPA paths without the orchestra checkout, a browser or a network connection.
import assert from 'node:assert/strict';
import { readIpaLine, readPieces, twoOnANote } from './g2p.mjs';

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

// English words with a reading of their own, only where the score has as many syllables
const en = (...pieces) => readPieces('en', pieces, () => []).map((p) => p && phones(p.onset) + p.nucleus.ipa + phones(p.coda));
assert.deepEqual(en('Aus', 'tra', 'li', 'an"'), ['ɔ', 'stɹeɪ', 'li', 'ən']);
assert.deepEqual(en('Aus', 'tra', 'lian'), [null, null, null]);
assert.deepEqual(en('waltzed'), ['wɔltst']);
console.log('sung pronunciation ok');
